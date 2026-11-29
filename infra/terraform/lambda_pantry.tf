# Canned & pantry crawler — ONE function, TWO schedules (one per retailer).
#
# Same zip, same handler, same CSV columns and proxy secret as Fruit & Veg,
# Meat and Snacks (lambda_snacks.tf). Only the targets and the output prefixes
# differ, so a bad pantry run cannot touch another shelf's series and the drift
# check compares pantry with pantry:
#
#   reports/supermarkets/woolworths/pantry/dt=.../<run_id>.csv + ...
#   reports/supermarkets/coles/pantry/dt=.../<run_id>.csv      + ...
#
# WHAT IS NEW HERE: MANY SHELVES, ONE RUN
# --------------------------------------
# Every other aisle is one browse node per retailer. Pantry cannot be: the
# Woolworths Pantry node reports 9,885 listings over 275 pages and the Coles one
# 6,167 over 129 (data/PANTRY_DISCOVERY.md §1), and both hold shelves this aisle
# excludes — tea and coffee, long-life milk, muesli bars, health foods — which
# your 15 Nov ruling puts out of scope. So each retailer's run names its shelves
# (`<RETAILER>_CATEGORY_TARGETS`, a JSON list) and the function crawls them back
# to back under ONE run id, writing ONE CSV.
#
# It must be one run, not one per shelf: the server's unit of capture is a run,
# and it treats two runs of the same retailer and category inside an hour as one
# capture photographed twice, keeping only one (observations.js collapseRuns).
# A run per shelf would quietly publish a single shelf — measured, it showed 237
# of 7,085 rows. See `_targets` and `_merge_manifests` in index.py; the manifest
# still lists every node, and each shelf keeps its own counts under `shelves`.
#
# Why two schedules rather than one invocation of both retailers: ~107 pages at
# Woolworths over 9 shelves and ~85 at Coles over 14, through the residential
# proxy. Either alone fits the 900 s ceiling; the two together would not.
#
# Scheduled after the snack crawls, 30 minutes apart, so no two crawls hold
# proxy sessions at the same time.
#
# What the server does with the rows — the brand-or-own-label-tier key, the
# packed form, and a comparison only for an identical pack — is
# server/data/pantry/ and docs/PANTRY_DATA_TODO.md. The category is hidden on
# the site until the match lists are signed off (server/data/categories.js
# `public`).

locals {
  pantry_write_prefixes = compact([
    var.pantry_woolworths_output_prefix,
    var.pantry_coles_output_prefix,
  ])
  # Woolworths first, Coles 30 minutes later. Both twice daily, as every other
  # shelf is, and clear of the 07:00/07:20 and 19:00/19:20 snack windows.
  pantry_schedules = {
    woolworths = "cron(40 7,19 * * ? *)"
    coles      = "cron(10 8,20 * * ? *)"
  }
}

resource "aws_iam_role" "pantry_category" {
  name = "${var.project_name}-pantry-category"

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Action    = "sts:AssumeRole"
      Effect    = "Allow"
      Principal = { Service = "lambda.amazonaws.com" }
    }]
  })
}

resource "aws_iam_role_policy_attachment" "pantry_category_basic" {
  role       = aws_iam_role.pantry_category.name
  policy_arn = "arn:aws:iam::aws:policy/service-role/AWSLambdaBasicExecutionRole"
}

# Drift history: trailing manifests under the crawl prefixes (shared policy,
# lambda_crawler_shared.tf).
resource "aws_iam_role_policy" "pantry_category_read" {
  name   = "${var.project_name}-pantry-category-read"
  role   = aws_iam_role.pantry_category.id
  policy = data.aws_iam_policy_document.crawler_read_manifests.json
}

# Write scoped to exactly the two pantry prefixes, never delete: raw runs are
# immutable. This role cannot write into the fruit, meat or snack series.
resource "aws_iam_role_policy" "pantry_category_s3" {
  name = "${var.project_name}-pantry-category-s3"
  role = aws_iam_role.pantry_category.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = ["s3:PutObject"]
      Resource = [for p in local.pantry_write_prefixes : "${aws_s3_bucket.data.arn}/${p}/*"]
    }]
  })
}

resource "aws_iam_role_policy" "pantry_category_secret" {
  count = var.pantry_proxy_enabled ? 1 : 0

  name = "${var.project_name}-pantry-category-secret"
  role = aws_iam_role.pantry_category.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = ["secretsmanager:GetSecretValue"]
      Resource = data.aws_secretsmanager_secret.crawler_proxy_url.arn
    }]
  })
}

resource "aws_cloudwatch_log_group" "pantry_category" {
  name              = "/aws/lambda/${var.project_name}-pantry-category"
  retention_in_days = 30
}

resource "aws_lambda_function" "pantry_category" {
  function_name = "${var.project_name}-pantry-category"
  role          = aws_iam_role.pantry_category.arn
  handler       = "index.handler"
  runtime       = "python3.13"

  filename         = data.archive_file.category_crawler.output_path
  source_code_hash = data.archive_file.category_crawler.output_base64sha256

  timeout = var.pantry_timeout
  # 23 shelves of rows are held in memory until the CSV is written, and the
  # dedupe map holds one entry per SKU. 3,600 rows per retailer at ~1 KB is
  # comfortable here; this is the same 512 MB every other crawler uses.
  memory_size = 512

  environment {
    variables = {
      # The default for a hand-run invoke with no event; the schedules pass
      # one retailer each.
      RETAILERS     = join(",", var.pantry_retailers)
      OUTPUT_BUCKET = aws_s3_bucket.data.id

      # Two CSVs, one per retailer. No union file.
      COMBINED_OUTPUT_PREFIX = ""

      WOOLWORTHS_OUTPUT_PREFIX = var.pantry_woolworths_output_prefix
      # The shelves, as JSON. This is what makes the run multi-node; the
      # singular CATEGORY_ID/URL/NAME trio the other aisles use is not set.
      WOOLWORTHS_CATEGORY_TARGETS = jsonencode(var.pantry_woolworths_targets)
      WOOLWORTHS_POSTCODE         = var.woolworths_postcode
      # Same pinned store as every other shelf: 1101. One store for all of them
      # keeps the series comparable (drift.py checks it).
      WOOLWORTHS_EXPECTED_STORE_ID = var.woolworths_expected_store_id

      DRIFT_THRESHOLD_PCT = tostring(var.crawler_drift_threshold_pct)
      DRIFT_WINDOW        = tostring(var.crawler_drift_window)

      COLES_OUTPUT_PREFIX    = var.pantry_coles_output_prefix
      COLES_CATEGORY_TARGETS = jsonencode(var.pantry_coles_targets)
      COLES_POSTCODE         = var.coles_postcode
      COLES_BUILD_ID         = var.coles_build_id

      PAGE_DELAY_MS   = tostring(var.woolworths_page_delay_ms)
      CATEGORY_GAP_MS = tostring(var.pantry_category_gap_ms)

      PROXY_SECRET_ID       = var.pantry_proxy_enabled ? data.aws_secretsmanager_secret.crawler_proxy_url.name : ""
      PROXY_COUNTRY         = var.crawler_proxy_country
      PROXY_SESSION_MINUTES = tostring(var.crawler_proxy_session_minutes)
      PROXY_REQUIRED        = var.pantry_proxy_required ? "true" : "false"
      PROXY_PROBE           = var.crawler_proxy_probe ? "true" : "false"
    }
  }

  depends_on = [aws_cloudwatch_log_group.pantry_category]
}

# --------------------------------------------------------------- schedules

resource "aws_cloudwatch_event_rule" "pantry_category_daily" {
  for_each = local.pantry_schedules

  name        = "${var.project_name}-pantry-${each.key}-daily"
  description = "Twice-daily Canned & Pantry crawl — ${each.key} only, every in-scope shelf in one run"

  schedule_expression = each.value
  state               = var.pantry_schedule_enabled ? "ENABLED" : "DISABLED"
}

resource "aws_cloudwatch_event_target" "pantry_category_daily" {
  for_each = local.pantry_schedules

  rule  = aws_cloudwatch_event_rule.pantry_category_daily[each.key].name
  arn   = aws_lambda_function.pantry_category.arn
  input = jsonencode({ retailer = each.key })
}

resource "aws_lambda_permission" "pantry_category_events" {
  for_each = local.pantry_schedules

  statement_id  = "AllowExecutionFromEventBridge-${each.key}"
  action        = "lambda:InvokeFunction"
  function_name = aws_lambda_function.pantry_category.function_name
  principal     = "events.amazonaws.com"
  source_arn    = aws_cloudwatch_event_rule.pantry_category_daily[each.key].arn
}

# --------------------------------------------------------------- alarm

# Same meaning as the Fruit & Veg, Meat and Snacks ones: at least one
# retailer's half of today's pantry capture is missing. A single short SHELF
# does not fire this — it makes the run `partial`, which withholds _SUCCESS and
# is visible in the manifest — because losing one shelf of 23 is not the same
# event as losing the capture.
resource "aws_cloudwatch_metric_alarm" "pantry_category_errors" {
  alarm_name          = "${var.project_name}-pantry-category-errors"
  comparison_operator = "GreaterThanOrEqualToThreshold"
  evaluation_periods  = 1
  threshold           = 1
  period              = 86400
  statistic           = "Sum"
  namespace           = "AWS/Lambda"
  metric_name         = "Errors"
  treat_missing_data  = "notBreaching"

  dimensions = {
    FunctionName = aws_lambda_function.pantry_category.function_name
  }

  alarm_actions = [aws_sns_topic.alerts.arn]
  ok_actions    = [aws_sns_topic.alerts.arn]
}

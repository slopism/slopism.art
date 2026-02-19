# Slopism Landing — Infrastructure & Operations

## Overview

Static "coming soon" site for **slopism.art** and **slopism.org**, served via S3 + CloudFront + Route 53.

## Architecture

```
Browser → CloudFront (ECKNLD1VFCNS3) → S3 (slopism-landing)
              ↑                              ↑
         ACM cert (HTTPS)           OAC (auth, no public access)
              ↑
         Route 53 (DNS)
```

## AWS Resources

| Resource | ID / ARN | Region |
|---|---|---|
| **S3 Bucket** | `slopism-landing` | us-east-1 |
| **CloudFront Distribution** | `ECKNLD1VFCNS3` → `d23vu1k1nl6ba7.cloudfront.net` | Global |
| **CloudFront OAC** | `E26XINS1MJPP4L` (slopism-landing-oac) | Global |
| **CloudFront Function** | `slopism-url-rewrite` (viewer-request) | Global |
| **ACM Certificate (.art only, ISSUED)** | `arn:aws:acm:us-east-1:233207430850:certificate/ef67a36b-96bc-41c3-baed-65a11284fe09` | us-east-1 |
| **ACM Certificate (all domains, PENDING)** | `arn:aws:acm:us-east-1:233207430850:certificate/21b4c445-c89d-4b48-94e1-63ef6c31ed6c` | us-east-1 |
| **Route 53 Zone — slopism.art** | `Z10305143KN8PHEMPG3JP` | Global |
| **Route 53 Zone — slopism.org** | `Z00431174UIK8SDVSIYK` | Global |

## Domain Status

| Domain | Status | Notes |
|---|---|---|
| `slopism.art` | LIVE | Nameservers updated in GoDaddy, cert issued, CloudFront alias configured |
| `www.slopism.art` | LIVE | Same cert, same CloudFront alias |
| `slopism.org` | PENDING | Nameservers NOT yet updated in GoDaddy (still on domaincontrol.com) |
| `www.slopism.org` | PENDING | Blocked by .org nameserver issue |

### GoDaddy Nameservers

**slopism.art** (already set):
```
ns-872.awsdns-45.net
ns-1682.awsdns-18.co.uk
ns-359.awsdns-44.com
ns-1514.awsdns-61.org
```

**slopism.org** (NEEDS TO BE SET):
```
ns-542.awsdns-03.net
ns-460.awsdns-57.com
ns-1738.awsdns-25.co.uk
ns-1291.awsdns-33.org
```

## File Structure

```
copilot/temporal/
├── CLAUDE.md              ← this file
├── index.html             ← landing / coming soon page
├── logo.svg               ← brand logo (S mark)
├── cf-function.js         ← CloudFront Function source code
├── og.png                 ← OG image: "SLOPISM" text (1200x630, for Slack/Discord/iMessage)
├── og-manifesto.png       ← OG image for /manifesto (1200x630, same as og.png)
├── og-s.png               ← Twitter card image: gold S (600x600 square)
├── robots.txt             ← crawler permissions
├── sitemap.xml            ← sitemap for SEO
└── manifesto/
    └── index.html         ← /manifesto page (full manifesto text)
```

## OG / Social Card Images

Three images handle platform-specific social previews:

| File | Size | Content | Used by |
|---|---|---|---|
| `og.png` | 1200x630 | "SLOPISM" text, off-white on dark bg | `og:image` — Slack, Discord, iMessage, Facebook |
| `og-manifesto.png` | 1200x630 | Same as og.png | `og:image` on /manifesto page |
| `og-s.png` | 600x600 | Gold S on dark bg | `twitter:image` — X/Twitter thumbnail |

### Twitter card strategy

Both pages use `twitter:card = summary` (small square thumbnail) with `twitter:image` pointing to `og-s.png`. This shows a compact gold S in the card. The larger `og:image` is picked up by other platforms that prefer the 1200x630 format.

### Regenerating OG images

Images were generated with Pillow using Space Mono Bold. To regenerate:

```bash
# Setup (if /tmp/ogenv doesn't exist)
python3 -m venv /tmp/ogenv && /tmp/ogenv/bin/pip install Pillow

# Font (if /tmp/ogfonts/SpaceMono-Bold.ttf doesn't exist)
mkdir -p /tmp/ogfonts
curl -L -o /tmp/ogfonts/SpaceMono-Bold.ttf \
  "https://cdn.jsdelivr.net/fontsource/fonts/space-mono@latest/latin-700-normal.ttf"

# Generate (adjust script as needed)
/tmp/ogenv/bin/python3 - <<'PY'
from PIL import Image, ImageDraw, ImageFont
font = ImageFont.truetype("/tmp/ogfonts/SpaceMono-Bold.ttf", 72)
# ... see previous generation scripts
PY
```

### Twitter card cache

Twitter caches cards aggressively. After updating OG images/meta:
- **Query param trick**: Share the URL with `?v=2` (or any param) to force a fresh fetch
- **Tweet-and-delete**: Tweet the URL, Twitter fetches fresh metadata, then delete the tweet
- **Wait**: Cache expires naturally in ~7 days

## "Declare Yourself" Section

Both pages include a social sharing CTA with pre-filled intent URLs.

**Landing page** (`index.html`): "Or skip it and declare yourself." — placed between the manifesto link and social icons.

**Manifesto page** (`manifesto/index.html`): "The manifesto is live. The movement is open." — placed between the article and footer.

Both share the same button pattern:

```
I'm a Slopist → 𝕏    →  twitter.com/intent/tweet?text=...
I'm a Slopist → Bluesky  →  bsky.app/intent/compose?text=...
```

Pre-filled text: `I'm a Slopist. The slop is the material, not the product. slopism.art/manifesto #slopism`

## CloudFront Function: URL Rewrite

The function `slopism-url-rewrite` handles subdirectory routing since S3 OAC doesn't auto-resolve index files:

- `/manifesto` → `/manifesto/index.html`
- `/manifesto/` → `/manifesto/index.html`
- `/foo.css` → `/foo.css` (files with extensions left alone)

Source code is in `cf-function.js`.

### Updating the function

**IMPORTANT**: Always pass function code via `fileb://` (file), never inline. Inline code gets corrupted.

```bash
# 1. Edit cf-function.js locally

# 2. Get current ETag
ETAG=$(aws cloudfront describe-function --name slopism-url-rewrite --query 'ETag' --output text)

# 3. Update (from file)
aws cloudfront update-function \
  --name slopism-url-rewrite \
  --if-match "$ETAG" \
  --function-config '{"Comment":"Rewrite subdirectory URLs to index.html","Runtime":"cloudfront-js-2.0"}' \
  --function-code fileb://copilot/temporal/cf-function.js

# 4. Test before publishing
NEW_ETAG=$(aws cloudfront describe-function --name slopism-url-rewrite --query 'ETag' --output text)
aws cloudfront test-function \
  --name slopism-url-rewrite \
  --if-match "$NEW_ETAG" \
  --stage DEVELOPMENT \
  --event-object "$(echo '{"version":"1.0","context":{"eventType":"viewer-request"},"request":{"method":"GET","uri":"/manifesto","headers":{},"querystring":{}}}' | base64)"

# 5. Publish only if test passes (FunctionErrorMessage should be empty)
aws cloudfront publish-function --name slopism-url-rewrite --if-match "$NEW_ETAG"
```

## Common Operations

### Update the site content

After editing files locally, upload by file type and invalidate:

```bash
# ── HTML files ──
aws s3 cp copilot/temporal/index.html s3://slopism-landing/index.html \
  --content-type "text/html" --cache-control "max-age=300"

aws s3 cp copilot/temporal/manifesto/index.html s3://slopism-landing/manifesto/index.html \
  --content-type "text/html" --cache-control "max-age=300"

# ── PNG images (OG cards) ──
aws s3 cp copilot/temporal/og.png s3://slopism-landing/og.png \
  --content-type "image/png" --cache-control "max-age=86400"

aws s3 cp copilot/temporal/og-manifesto.png s3://slopism-landing/og-manifesto.png \
  --content-type "image/png" --cache-control "max-age=86400"

aws s3 cp copilot/temporal/og-s.png s3://slopism-landing/og-s.png \
  --content-type "image/png" --cache-control "max-age=86400"

# ── XML / TXT ──
aws s3 cp copilot/temporal/sitemap.xml s3://slopism-landing/sitemap.xml \
  --content-type "application/xml" --cache-control "max-age=86400"

aws s3 cp copilot/temporal/robots.txt s3://slopism-landing/robots.txt \
  --content-type "text/plain" --cache-control "max-age=86400"

# ── Invalidate CloudFront cache (REQUIRED, takes ~1-2 min) ──
aws cloudfront create-invalidation --distribution-id ECKNLD1VFCNS3 --paths "/*"
```

**Note**: Do NOT use `s3 sync --content-type` for the whole directory — it applies the same MIME type to all files. Always upload each file type separately with the correct `--content-type`.

### Add a new page (e.g. /about)

1. Create `copilot/temporal/about/index.html`
2. Upload: `aws s3 cp copilot/temporal/about/index.html s3://slopism-landing/about/index.html --content-type "text/html" --cache-control "max-age=300"`
3. Invalidate: `aws cloudfront create-invalidation --distribution-id ECKNLD1VFCNS3 --paths "/*"`
4. The CloudFront Function handles `/about` → `/about/index.html` automatically

### Wire up slopism.org (once nameservers are updated)

Once GoDaddy nameservers for .org are changed and DNS propagates:

```bash
# 1. Check if the combined cert has issued
aws acm describe-certificate \
  --certificate-arn "arn:aws:acm:us-east-1:233207430850:certificate/21b4c445-c89d-4b48-94e1-63ef6c31ed6c" \
  --region us-east-1 --query 'Certificate.Status' --output text

# 2. If still PENDING, wait for validation. Check per-domain:
aws acm describe-certificate \
  --certificate-arn "arn:aws:acm:us-east-1:233207430850:certificate/21b4c445-c89d-4b48-94e1-63ef6c31ed6c" \
  --region us-east-1 \
  --query 'Certificate.DomainValidationOptions[].[DomainName, ValidationStatus]' --output table

# 3. Once cert is ISSUED, update CloudFront to add .org aliases:
#    - Get current config: aws cloudfront get-distribution-config --id ECKNLD1VFCNS3
#    - Add "slopism.org" and "www.slopism.org" to Aliases
#    - Switch ViewerCertificate.ACMCertificateArn to the combined cert
#    - Update: aws cloudfront update-distribution --id ECKNLD1VFCNS3 --if-match <ETag> --distribution-config file://config.json

# 4. Add Route 53 records for .org:
aws route53 change-resource-record-sets \
  --hosted-zone-id Z00431174UIK8SDVSIYK \
  --change-batch '{
    "Changes": [
      {
        "Action": "CREATE",
        "ResourceRecordSet": {
          "Name": "slopism.org",
          "Type": "A",
          "AliasTarget": {
            "HostedZoneId": "Z2FDTNDATAQYW2",
            "DNSName": "d23vu1k1nl6ba7.cloudfront.net",
            "EvaluateTargetHealth": false
          }
        }
      },
      {
        "Action": "CREATE",
        "ResourceRecordSet": {
          "Name": "slopism.org",
          "Type": "AAAA",
          "AliasTarget": {
            "HostedZoneId": "Z2FDTNDATAQYW2",
            "DNSName": "d23vu1k1nl6ba7.cloudfront.net",
            "EvaluateTargetHealth": false
          }
        }
      },
      {
        "Action": "CREATE",
        "ResourceRecordSet": {
          "Name": "www.slopism.org",
          "Type": "A",
          "AliasTarget": {
            "HostedZoneId": "Z2FDTNDATAQYW2",
            "DNSName": "d23vu1k1nl6ba7.cloudfront.net",
            "EvaluateTargetHealth": false
          }
        }
      },
      {
        "Action": "CREATE",
        "ResourceRecordSet": {
          "Name": "www.slopism.org",
          "Type": "AAAA",
          "AliasTarget": {
            "HostedZoneId": "Z2FDTNDATAQYW2",
            "DNSName": "d23vu1k1nl6ba7.cloudfront.net",
            "EvaluateTargetHealth": false
          }
        }
      }
    ]
  }'
```

### Check distribution status

```bash
aws cloudfront get-distribution --id ECKNLD1VFCNS3 --query 'Distribution.Status' --output text
```

### Check DNS propagation

```bash
dig +short NS slopism.art
dig +short NS slopism.org
dig +short A slopism.art
```

## Tracking

Google Analytics: `G-F6917MT0WG` (included in both pages)

## Social Links

- X: https://x.com/slopism_art
- Bluesky: https://bsky.app/profile/slopism.bsky.social
- GitHub: https://github.com/slopism

## Design System (from Boira)

- **Background**: `#0a0a0f` (primary), `#12121a` (elevated)
- **Text**: `#e8e4dc` (primary), `#8a8678` (secondary), `#5a5650` (tertiary)
- **Accent**: `#d4a82a` (gold), `#9a7a1a` (gold dim)
- **Border**: `#1f1f2a`
- **Fonts**: Space Mono (display/mono), Space Grotesk (body/UI)
- **All styles are inline** in each HTML file (no external CSS)

## Gotchas & Lessons Learned

- **CloudFront Function code must be passed via `fileb://`** — inline code via `--function-code "..."` gets corrupted at byte boundaries and causes 503 errors. Always write to a file first.
- **Always test CF functions before publishing** — use `aws cloudfront test-function` with a sample event. Check `FunctionErrorMessage` is empty.
- **S3 OAC doesn't resolve subdirectory index files** — unlike S3 website hosting, the REST API doesn't serve `dir/index.html` when you request `dir`. That's why the CloudFront Function exists.
- **ACM certificates must cover ALL listed SANs to issue** — a cert with `slopism.art + slopism.org` won't issue until both domains validate. Create separate certs if one domain isn't ready.
- **CloudFront's hosted zone ID is always `Z2FDTNDATAQYW2`** — this is a fixed constant for all CloudFront distributions, used in Route 53 alias targets.
- **Custom error 403 → `/index.html` (200)** exists so that unknown paths show the homepage instead of an XML error. This interacts with the URL rewrite function: the function runs first, and the 403 fallback catches anything that still doesn't match an S3 object.
- **Twitter caches cards aggressively** — no official way to force a re-fetch. Workarounds: append `?v=2` query param, tweet-and-delete, or wait ~7 days.
- **Use separate `twitter:image` and `og:image`** — Twitter respects `twitter:image` over `og:image`. Use `twitter:card=summary` with a 600x600 square for a compact thumbnail, while `og:image` carries the 1200x630 banner for other platforms.

## Notes

- S3 bucket is NOT publicly accessible — all access goes through CloudFront OAC
- Cache TTL is 300s (5 min) via `Cache-Control: max-age=300`
- CloudFront uses `PriceClass_100` (US/EU only, cheapest)
- AWS account: `233207430850`, IAM user: `copilot-cli-user`

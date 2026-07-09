# ChainTelemetryLayer

Purpose: debug overlay near chain nodes with camera-relative telemetry.

## Responsibilities

- Show short, readable labels near visible chain nodes.
- Report distance and camera-space relative coordinates.
- Expose a list of currently rendered node telemetry to the dock.
- Respect visibility toggle (`nodeTelemetry` switch).

## Notes

- This is debug UI, not final art output.
- Keep label count capped for readability and performance.

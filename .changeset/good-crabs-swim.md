---
"blocky-ui": minor
---

Password sign-in

## Highlights

Protect the dashboard, the settings and the API with a password. Sign-ins stay valid for 30 days by default, and repeated wrong passwords are slowed down and blocked for 15 minutes.

### Configuration

```yaml
auth:
  password: file:/run/secrets/blocky_ui_password
  sessionDays: 30
```

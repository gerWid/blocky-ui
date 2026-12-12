---
"blocky-ui": minor
---

Edit Blocky's configuration

## Highlights

A new Settings page edits Blocky's `config.yml` and local list files, so allowlist entries, block lists, client groups, local DNS records, upstream resolvers and the remaining Blocky options no longer need a text editor. Only changed values are written; comments and the order of untouched settings stay as they are.

- Before every change, the previous file is saved as a backup. The last 7 backups per file are kept and can be viewed and restored from the Settings page.
- List files such as an allowlist take effect right away through a list refresh. Configuration changes restart the Blocky container through Docker. If Blocky does not come back, the previous configuration is restored automatically.
- Database passwords in `queryLog.target` and Redis passwords are never sent to the browser.
- A YAML editor covers settings without a form.

### Configuration

Mount Blocky's config folder into BlockyUI with write access and add `blockyConfig` to the server:

```yaml
servers:
  home:
    url: http://blocky:4000
    blockyConfig:
      file: /blocky/config.yml
      pathMap:
        /app/config: /blocky
      container: blocky
```

To restart Blocky, BlockyUI needs access to the Docker socket or to a socket proxy that allows inspecting and restarting containers. See [blocky-ui.example.yml](blocky-ui.example.yml) for all options.

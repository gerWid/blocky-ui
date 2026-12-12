---
"blocky-ui": minor
---

Show MySQL query log times correctly when Blocky writes local time. MySQL stores timestamps without a time zone, and BlockyUI read them as UTC, so with `loc=Local` in Blocky's connection string every entry appeared shifted by the UTC offset, for example one hour later in Germany. Set the time zone of a MySQL log source, or the `TZ` environment variable of BlockyUI:

```yaml
logSources:
  home:
    type: mysql
    target: mysql://blocky:change-me@mariadb:3306/blocky
    timezone: Europe/Berlin
```

The time zone also applies to time filters and chart buckets.

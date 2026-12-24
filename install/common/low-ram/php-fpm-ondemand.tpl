; Silicon Panel — Ultra-Low-RAM PHP-FPM Ondemand Pool Template
; Powered by Silicon Empire Ltd · Authored by Md Mainul Hasan · GPLv3
;
; Idle sites spawn ZERO PHP-FPM workers (0 MB idle worker RAM).
; Workers spin up on demand, exit after 10s idle, and recycle every 500 requests
; to eliminate long-lived PHP memory leaks on 512MB–1GB VPS nodes.

[%domain%]
listen = /run/php/php%backend_version%-fpm-%domain%.sock
listen.owner = %user%
listen.group = www-data
listen.mode = 0660

user = %user%
group = %user%

; Zero-idle ondemand worker scaling
pm = ondemand
pm.max_children = 4
pm.process_idle_timeout = 10s
pm.max_requests = 500
pm.status_path = /status

; Strict per-worker memory & execution ceilings
php_admin_value[memory_limit] = 128M
php_admin_value[max_execution_time] = 60
php_admin_value[post_max_size] = 64M
php_admin_value[upload_max_filesize] = 64M
php_admin_value[opcache.enable] = 1
php_admin_value[opcache.memory_consumption] = 32
php_admin_value[opcache.interned_strings_buffer] = 4
php_admin_value[opcache.max_accelerated_files] = 2000

; Per-tenant filesystem & session isolation
php_admin_value[upload_tmp_dir] = /home/%user%/tmp
php_admin_value[session.save_path] = /home/%user%/tmp
php_admin_value[open_basedir] = /home/%user%/.composer:/home/%user%/web/%domain%/public_html:/home/%user%/web/%domain%/private:/home/%user%/web/%domain%/public_shtml:/home/%user%/tmp:/tmp:/usr/share
php_admin_value[sendmail_path] = /usr/sbin/sendmail -t -i -f admin@%domain%

env[PATH] = /usr/local/bin:/usr/bin:/bin
env[TMP] = /home/%user%/tmp
env[TMPDIR] = /home/%user%/tmp
env[TEMP] = /home/%user%/tmp

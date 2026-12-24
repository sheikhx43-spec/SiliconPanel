# Modified by Silicon Empire Ltd (https://siliconpanel.com) — Author: Md Mainul Hasan (2026, GPLv3)
# Derived from upstream Hestia Control Panel / VestaCP (original upstream copyright notices preserved)
server {
	listen      directIP:80 default_server;
	server_name _;
	access_log  off;
	error_log   /dev/null;

	location / {
		root /var/www/html;

		location /phpmyadmin/ {
			alias  /var/www/document_errors/;
			return 404;
		}

		location /phppgadmin/ {
			alias  /var/www/document_errors/;
			return 404;
		}

		location /webmail {
			alias  /var/www/document_errors/;
			return 404;
		}

		location /webmail/ {
			alias  /var/www/document_errors/;
			return 404;
		}

		location /error/ {
			alias /var/www/document_errors/;
		}
	}
}

server {
	listen              directIP:443 default_server ssl;
	server_name         _;
	access_log          off;
	error_log           /dev/null;
	ssl_certificate     /usr/local/siliconpanel/ssl/certificate.crt;
	ssl_certificate_key /usr/local/siliconpanel/ssl/certificate.key;
	return              301 http://$host$request_uri;

	location / {
		root /var/www/document_errors/;
	}

	location /error/ {
		alias /var/www/document_errors/;
	}
}
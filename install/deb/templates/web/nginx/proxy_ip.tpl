# Modified by Silicon Empire Ltd (https://siliconpanel.com) — Author: Md Mainul Hasan (2026, GPLv3)
# Derived from upstream Hestia Control Panel / VestaCP (original upstream copyright notices preserved)
server {
	listen %ip%:%proxy_port% default_server;
	server_name _;
	access_log off;
	error_log /dev/null;

	location / {
		proxy_pass http://%ip%:%web_port%;
   }
}

server {
	listen %ip%:%proxy_ssl_port% default_server ssl;
	server_name _;
	access_log off;
	error_log /dev/null;

	ssl_certificate     /usr/local/siliconpanel/ssl/certificate.crt;
	ssl_certificate_key /usr/local/siliconpanel/ssl/certificate.key;

	return 301 http://$host$request_uri;

	location / {
		root /var/www/document_errors/;
	}

	location /error/ {
		alias /var/www/document_errors/;
	}
}

#!/bin/bash
# Modified by Silicon Empire Ltd (https://siliconpanel.com) — Author: Md Mainul Hasan (2026, GPLv3)
# Derived from upstream Hestia Control Panel / VestaCP (original upstream copyright notices preserved)

# Function Description
# Manual upgrade script from Nginx + Apache2 + PHP-FPM to Nginx + PHP-FPM

#----------------------------------------------------------#
#                    Variable&Function                     #
#----------------------------------------------------------#

# Includes
# shellcheck source=/etc/siliconpanel/siliconpanel.conf
source /etc/siliconpanel/siliconpanel.conf
# shellcheck source=/usr/local/siliconpanel/func/main.sh
source $HESTIA/func/main.sh
# shellcheck source=/usr/local/siliconpanel/conf/siliconpanel.conf
source $HESTIA/conf/siliconpanel.conf

#----------------------------------------------------------#
#                    Verifications                         #
#----------------------------------------------------------#

if [ "$WEB_BACKEND" != "php-fpm" ]; then
	check_result $E_NOTEXISTS "PHP-FPM is not enabled" > /dev/null
	exit 1
fi

if [ "$WEB_SYSTEM" != "apache2" ]; then
	check_result $E_NOTEXISTS "Apache2 is not enabled" > /dev/null
	exit 1
fi

#----------------------------------------------------------#
#                       Action                             #
#----------------------------------------------------------#

# Remove apache2 from config
sed -i "/^WEB_PORT/d" $HESTIA/conf/siliconpanel.conf $HESTIA/conf/defaults/hestia.conf
sed -i "/^WEB_SSL/d" $HESTIA/conf/siliconpanel.conf $HESTIA/conf/defaults/hestia.conf
sed -i "/^WEB_SSL_PORT/d" $HESTIA/conf/siliconpanel.conf $HESTIA/conf/defaults/hestia.conf
sed -i "/^WEB_RGROUPS/d" $HESTIA/conf/siliconpanel.conf $HESTIA/conf/defaults/hestia.conf
sed -i "/^WEB_SYSTEM/d" $HESTIA/conf/siliconpanel.conf $HESTIA/conf/defaults/hestia.conf

# Remove nginx (proxy) from config
sed -i "/^PROXY_PORT/d" $HESTIA/conf/siliconpanel.conf $HESTIA/conf/defaults/hestia.conf
sed -i "/^PROXY_SSL_PORT/d" $HESTIA/conf/siliconpanel.conf $HESTIA/conf/defaults/hestia.conf
sed -i "/^PROXY_SYSTEM/d" $HESTIA/conf/siliconpanel.conf $HESTIA/conf/defaults/hestia.conf

# Add Nginx settings to config
echo "WEB_PORT='80'" >> $HESTIA/conf/siliconpanel.conf
echo "WEB_SSL='openssl'" >> $HESTIA/conf/siliconpanel.conf
echo "WEB_SSL_PORT='443'" >> $HESTIA/conf/siliconpanel.conf
echo "WEB_SYSTEM='nginx'" >> $HESTIA/conf/siliconpanel.conf

# Add Nginx settings to config
echo "WEB_PORT='80'" >> $HESTIA/conf/defaults/hestia.conf
echo "WEB_SSL='openssl'" >> $HESTIA/conf/defaults/hestia.conf
echo "WEB_SSL_PORT='443'" >> $HESTIA/conf/defaults/hestia.conf
echo "WEB_SYSTEM='nginx'" >> $HESTIA/conf/defaults/hestia.conf

rm $HESTIA/conf/defaults/hestia.conf
cp $HESTIA/conf/siliconpanel.conf $HESTIA/conf/defaults/hestia.conf

# Rebuild web config

for user in $($BIN/v-list-users plain | cut -f1); do
	echo $user
	for domain in $($BIN/v-list-web-domains $user plain | cut -f1); do
		$BIN/v-change-web-domain-tpl $user $domain 'default'
		$BIN/v-rebuild-web-domain $user $domain no
	done
done

systemctl restart nginx

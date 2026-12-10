FROM php:8.5-apache-bookworm
ENV APACHE_DOCUMENT_ROOT=/var/www/html/public
RUN apt-get update && apt-get install -y --no-install-recommends libpq-dev libzip-dev libonig-dev libxml2-dev unzip curl \
    && docker-php-ext-install pdo_pgsql bcmath zip \
    && php -r 'exit(extension_loaded("mbstring") && extension_loaded("dom") ? 0 : 1);' \
    && a2enmod rewrite headers \
    && sed -i 's!/var/www/html!/var/www/html/public!g' /etc/apache2/sites-available/000-default.conf \
    && rm -rf /var/lib/apt/lists/* \
    && cp "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini" \
    && printf 'upload_max_filesize=64M\npost_max_size=66M\n' > "$PHP_INI_DIR/conf.d/uploads.ini"
COPY --from=composer:2 /usr/bin/composer /usr/local/bin/composer
WORKDIR /var/www/html
COPY composer.json composer.lock ./
RUN --mount=type=cache,id=hme-composer,target=/tmp/composer-cache,sharing=locked \
    COMPOSER_CACHE_DIR=/tmp/composer-cache composer install --no-dev --no-interaction --prefer-dist --no-scripts --no-autoloader
COPY . .
RUN mkdir -p bootstrap/cache storage/app/private storage/app/public storage/framework/cache/data storage/framework/sessions storage/framework/views storage/logs \
    && composer dump-autoload --no-dev --optimize \
    && chown -R www-data:www-data storage bootstrap/cache

ARG CLINICAL_LARGE_STUDIES=0
RUN if [ "$CLINICAL_LARGE_STUDIES" = 1 ]; then \
        printf 'upload_max_filesize=0\npost_max_size=0\nmax_input_time=600\n' > "$PHP_INI_DIR/conf.d/uploads.ini"; \
        printf '<LocationMatch "^/api/v1/estudios/[0-9a-fA-F-]+/archivo$">\n    LimitRequestBody 0\n</LocationMatch>\n' > /etc/apache2/conf-available/clinical-studies.conf; \
        a2enconf clinical-studies; \
    fi

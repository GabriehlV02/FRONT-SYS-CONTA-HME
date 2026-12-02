\set ON_ERROR_STOP on
\getenv estudios_password HME_ESTUDIOS_PASSWORD
\getenv rrhh_password HME_RRHH_PASSWORD
SELECT format('CREATE ROLE hme_estudios LOGIN PASSWORD %L', :'estudios_password')
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'hme_estudios') \gexec
SELECT format('CREATE ROLE hme_rrhh LOGIN PASSWORD %L', :'rrhh_password')
WHERE NOT EXISTS (SELECT FROM pg_roles WHERE rolname = 'hme_rrhh') \gexec
SELECT 'CREATE DATABASE sys_estudios_hme OWNER hme_estudios'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'sys_estudios_hme') \gexec
SELECT 'CREATE DATABASE sys_rrhh_hme OWNER hme_rrhh'
WHERE NOT EXISTS (SELECT FROM pg_database WHERE datname = 'sys_rrhh_hme') \gexec
REVOKE CONNECT ON DATABASE sys_estudios_hme FROM PUBLIC;
REVOKE CONNECT ON DATABASE sys_rrhh_hme FROM PUBLIC;
GRANT CONNECT ON DATABASE sys_estudios_hme TO hme_estudios;
GRANT CONNECT ON DATABASE sys_rrhh_hme TO hme_rrhh;

\set ON_ERROR_STOP on
\getenv clinico_password HME_CLINICO_PASSWORD
\getenv contable_password HME_CONTABLE_PASSWORD
CREATE ROLE hme_clinico LOGIN PASSWORD :'clinico_password';
CREATE ROLE hme_contable LOGIN PASSWORD :'contable_password';
CREATE DATABASE sys_clinico_hme OWNER hme_clinico;
CREATE DATABASE sys_conta_hme OWNER hme_contable;
REVOKE CONNECT ON DATABASE sys_clinico_hme FROM PUBLIC;
REVOKE CONNECT ON DATABASE sys_conta_hme FROM PUBLIC;
GRANT CONNECT ON DATABASE sys_clinico_hme TO hme_clinico;
GRANT CONNECT ON DATABASE sys_conta_hme TO hme_contable;

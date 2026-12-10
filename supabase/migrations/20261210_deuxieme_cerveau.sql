-- Mon 2e cerveau (JP, 10 déc. 2026) : jp_knowledge garde aussi les idées et pensées de JP (type « idee »).
alter table jp_knowledge drop constraint if exists jp_knowledge_source_type_check;
alter table jp_knowledge add constraint jp_knowledge_source_type_check
  check (source_type = any (array['livre','video','cours','balado','mentor','article','experience','idee']));

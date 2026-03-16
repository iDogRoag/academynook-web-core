
-- Fix provider_id for mock users: should be email for email provider
UPDATE auth.identities i
SET provider_id = u.email
FROM auth.users u
WHERE i.user_id = u.id
  AND i.provider = 'email'
  AND u.email LIKE '%@mock.test'
  AND i.provider_id != u.email;

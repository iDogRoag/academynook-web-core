
-- Fix identity data for mock users to include all required fields
UPDATE auth.identities i
SET identity_data = jsonb_build_object(
  'sub', i.user_id::text,
  'email', u.email,
  'email_verified', true,
  'phone_verified', false
)
FROM auth.users u
WHERE i.user_id = u.id
  AND u.email LIKE '%@mock.test'
  AND i.provider = 'email';

-- Also ensure raw_app_meta_data has provider info
UPDATE auth.users
SET raw_app_meta_data = jsonb_build_object(
  'provider', 'email',
  'providers', ARRAY['email']
)
WHERE email LIKE '%@mock.test'
AND (raw_app_meta_data IS NULL OR raw_app_meta_data->>'provider' IS NULL);


-- Create 10 parent mock users
DO $$
DECLARE
  parent_ids uuid[] := ARRAY[
    gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid(),
    gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid()
  ];
  tutor_ids uuid[] := ARRAY[
    gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid(),
    gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid(), gen_random_uuid()
  ];
  parent_names text[] := ARRAY['Sarah Johnson','Michael Chen','Jessica Williams','David Martinez','Amanda Thompson','Robert Kim','Emily Davis','James Wilson','Lisa Anderson','Christopher Brown'];
  parent_emails text[] := ARRAY['sarah.j@mock.test','michael.c@mock.test','jessica.w@mock.test','david.m@mock.test','amanda.t@mock.test','robert.k@mock.test','emily.d@mock.test','james.w@mock.test','lisa.a@mock.test','chris.b@mock.test'];
  tutor_names text[] := ARRAY['Dr. Priya Patel','Marcus Rivera','Hannah Lee','Omar Hassan','Sophie Turner','Daniel Nakamura','Grace Okonkwo','Alex Fernandez','Rachel Nguyen','Ethan Goldberg'];
  tutor_emails text[] := ARRAY['priya.p@mock.test','marcus.r@mock.test','hannah.l@mock.test','omar.h@mock.test','sophie.t@mock.test','daniel.n@mock.test','grace.o@mock.test','alex.f@mock.test','rachel.n@mock.test','ethan.g@mock.test'];
  i int;
BEGIN
  -- Insert parent auth users + profiles
  FOR i IN 1..10 LOOP
    INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token)
    VALUES (
      parent_ids[i], '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      parent_emails[i], crypt('MockPass123!', gen_salt('bf')), now(),
      jsonb_build_object('full_name', parent_names[i], 'user_type', 'parent', 'email', parent_emails[i], 'email_verified', true),
      now(), now(), '', ''
    );
    INSERT INTO auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
    VALUES (
      gen_random_uuid(), parent_ids[i], parent_ids[i]::text, 'email',
      jsonb_build_object('sub', parent_ids[i]::text, 'email', parent_emails[i]),
      now(), now(), now()
    );
  END LOOP;

  -- Insert tutor auth users + profiles
  FOR i IN 1..10 LOOP
    INSERT INTO auth.users (id, instance_id, aud, role, email, encrypted_password, email_confirmed_at, raw_user_meta_data, created_at, updated_at, confirmation_token, recovery_token)
    VALUES (
      tutor_ids[i], '00000000-0000-0000-0000-000000000000', 'authenticated', 'authenticated',
      tutor_emails[i], crypt('MockPass123!', gen_salt('bf')), now(),
      jsonb_build_object('full_name', tutor_names[i], 'user_type', 'tutor', 'email', tutor_emails[i], 'email_verified', true),
      now(), now(), '', ''
    );
    INSERT INTO auth.identities (id, user_id, provider_id, provider, identity_data, last_sign_in_at, created_at, updated_at)
    VALUES (
      gen_random_uuid(), tutor_ids[i], tutor_ids[i]::text, 'email',
      jsonb_build_object('sub', tutor_ids[i]::text, 'email', tutor_emails[i]),
      now(), now(), now()
    );
  END LOOP;
END $$;

-- Insert parent profiles (trigger should handle this, but let's ensure they exist)
INSERT INTO profiles (user_id, full_name, user_type, bio, phone, address)
SELECT id, raw_user_meta_data->>'full_name', 'parent',
  CASE 
    WHEN email = 'sarah.j@mock.test' THEN 'Mother of two looking for math and science tutors.'
    WHEN email = 'michael.c@mock.test' THEN 'Father seeking language arts help for my daughter.'
    WHEN email = 'jessica.w@mock.test' THEN 'Single mom looking for affordable group tutoring.'
    WHEN email = 'david.m@mock.test' THEN 'Looking for STEM tutors for my two sons.'
    WHEN email = 'amanda.t@mock.test' THEN 'Need help with my child''s reading comprehension.'
    WHEN email = 'robert.k@mock.test' THEN 'Searching for a patient math tutor for my teen.'
    WHEN email = 'emily.d@mock.test' THEN 'Looking for SAT prep tutors in our area.'
    WHEN email = 'james.w@mock.test' THEN 'Parent of three, need group discounts for tutoring.'
    WHEN email = 'lisa.a@mock.test' THEN 'My daughter needs chemistry and physics help.'
    ELSE 'Homeschool parent looking for supplemental tutoring.'
  END,
  '+1-555-010' || ROW_NUMBER() OVER (ORDER BY email),
  CASE 
    WHEN email = 'sarah.j@mock.test' THEN '123 Oak Street, Austin, TX'
    WHEN email = 'michael.c@mock.test' THEN '456 Maple Ave, Seattle, WA'
    WHEN email = 'jessica.w@mock.test' THEN '789 Pine Road, Denver, CO'
    WHEN email = 'david.m@mock.test' THEN '321 Elm Blvd, Miami, FL'
    WHEN email = 'amanda.t@mock.test' THEN '654 Cedar Lane, Portland, OR'
    WHEN email = 'robert.k@mock.test' THEN '987 Birch Court, Chicago, IL'
    WHEN email = 'emily.d@mock.test' THEN '147 Walnut St, Boston, MA'
    WHEN email = 'james.w@mock.test' THEN '258 Spruce Way, San Diego, CA'
    WHEN email = 'lisa.a@mock.test' THEN '369 Ash Drive, Nashville, TN'
    ELSE '741 Hickory Pl, Charlotte, NC'
  END
FROM auth.users WHERE email LIKE '%@mock.test' AND raw_user_meta_data->>'user_type' = 'parent'
ON CONFLICT (user_id) DO UPDATE SET bio = EXCLUDED.bio, phone = EXCLUDED.phone, address = EXCLUDED.address;

-- Insert tutor profiles
INSERT INTO profiles (user_id, full_name, user_type, bio, phone, subjects, hourly_rate, experience_years, address, verified)
SELECT id, raw_user_meta_data->>'full_name', 'tutor',
  CASE 
    WHEN email = 'priya.p@mock.test' THEN 'PhD in Mathematics with 8 years of tutoring experience.'
    WHEN email = 'marcus.r@mock.test' THEN 'Certified English teacher passionate about creative writing.'
    WHEN email = 'hannah.l@mock.test' THEN 'CS graduate specializing in Python and web development.'
    WHEN email = 'omar.h@mock.test' THEN 'Physics and chemistry tutor with lab experience.'
    WHEN email = 'sophie.t@mock.test' THEN 'SAT/ACT prep specialist with proven results.'
    WHEN email = 'daniel.n@mock.test' THEN 'Bilingual Japanese-English tutor. Also teach math.'
    WHEN email = 'grace.o@mock.test' THEN 'Biology and AP Sciences tutor. Former MIT researcher.'
    WHEN email = 'alex.f@mock.test' THEN 'Spanish language tutor and history buff. Native speaker.'
    WHEN email = 'rachel.n@mock.test' THEN 'Elementary education specialist. Patient with young learners.'
    ELSE 'Economics and business tutor. MBA from Wharton.'
  END,
  '+1-555-020' || ROW_NUMBER() OVER (ORDER BY email),
  CASE 
    WHEN email = 'priya.p@mock.test' THEN ARRAY['Mathematics','Calculus','Algebra']
    WHEN email = 'marcus.r@mock.test' THEN ARRAY['English','Creative Writing','Literature']
    WHEN email = 'hannah.l@mock.test' THEN ARRAY['Computer Science','Python','Web Development']
    WHEN email = 'omar.h@mock.test' THEN ARRAY['Physics','Chemistry','Science']
    WHEN email = 'sophie.t@mock.test' THEN ARRAY['SAT Prep','ACT Prep','Test Strategy']
    WHEN email = 'daniel.n@mock.test' THEN ARRAY['Japanese','ESL','Mathematics']
    WHEN email = 'grace.o@mock.test' THEN ARRAY['Biology','AP Biology','AP Chemistry']
    WHEN email = 'alex.f@mock.test' THEN ARRAY['Spanish','History','Social Studies']
    WHEN email = 'rachel.n@mock.test' THEN ARRAY['Reading','Elementary Math','Phonics']
    ELSE ARRAY['Economics','Business Studies','Finance']
  END,
  CASE 
    WHEN email = 'priya.p@mock.test' THEN 45
    WHEN email = 'marcus.r@mock.test' THEN 35
    WHEN email = 'hannah.l@mock.test' THEN 50
    WHEN email = 'omar.h@mock.test' THEN 40
    WHEN email = 'sophie.t@mock.test' THEN 55
    WHEN email = 'daniel.n@mock.test' THEN 38
    WHEN email = 'grace.o@mock.test' THEN 48
    WHEN email = 'alex.f@mock.test' THEN 32
    WHEN email = 'rachel.n@mock.test' THEN 30
    ELSE 60
  END,
  CASE 
    WHEN email = 'priya.p@mock.test' THEN 8
    WHEN email = 'marcus.r@mock.test' THEN 5
    WHEN email = 'hannah.l@mock.test' THEN 3
    WHEN email = 'omar.h@mock.test' THEN 6
    WHEN email = 'sophie.t@mock.test' THEN 7
    WHEN email = 'daniel.n@mock.test' THEN 4
    WHEN email = 'grace.o@mock.test' THEN 9
    WHEN email = 'alex.f@mock.test' THEN 2
    WHEN email = 'rachel.n@mock.test' THEN 10
    ELSE 6
  END,
  CASE 
    WHEN email = 'priya.p@mock.test' THEN '100 University Ave, Austin, TX'
    WHEN email = 'marcus.r@mock.test' THEN '200 College Blvd, Seattle, WA'
    WHEN email = 'hannah.l@mock.test' THEN '300 Tech Park, Denver, CO'
    WHEN email = 'omar.h@mock.test' THEN '400 Science Dr, Miami, FL'
    WHEN email = 'sophie.t@mock.test' THEN '500 Prep Lane, Portland, OR'
    WHEN email = 'daniel.n@mock.test' THEN '600 Language Way, Chicago, IL'
    WHEN email = 'grace.o@mock.test' THEN '700 Research Ct, Boston, MA'
    WHEN email = 'alex.f@mock.test' THEN '800 Heritage Rd, San Diego, CA'
    WHEN email = 'rachel.n@mock.test' THEN '900 Learning Ln, Nashville, TN'
    ELSE '1000 Business Pk, Charlotte, NC'
  END,
  CASE WHEN email IN ('priya.p@mock.test','marcus.r@mock.test','omar.h@mock.test','sophie.t@mock.test','grace.o@mock.test','alex.f@mock.test','rachel.n@mock.test') THEN true ELSE false END
FROM auth.users WHERE email LIKE '%@mock.test' AND raw_user_meta_data->>'user_type' = 'tutor'
ON CONFLICT (user_id) DO UPDATE SET bio = EXCLUDED.bio, phone = EXCLUDED.phone, subjects = EXCLUDED.subjects, hourly_rate = EXCLUDED.hourly_rate, experience_years = EXCLUDED.experience_years, address = EXCLUDED.address, verified = EXCLUDED.verified;

-- Demo data for local development only. Fictional stores, no people.
-- Users are created through the invite flow or scripts/seed-demo.mjs.

insert into public.departments (name, address) values
  ('Store Berlin Mitte',  'Example Street 1, 10115 Berlin'),
  ('Store Hamburg Altona', 'Sample Road 2, 22765 Hamburg'),
  ('Store Munich East',   'Demo Avenue 3, 81667 Munich')
on conflict (name) do nothing;

-- German nationwide public holidays 2027.
insert into public.public_holidays (holiday_date, name) values
  ('2027-01-01', 'New Year''s Day'),
  ('2027-03-26', 'Good Friday'),
  ('2027-03-29', 'Easter Monday'),
  ('2027-05-01', 'Labour Day'),
  ('2027-05-06', 'Ascension Day'),
  ('2027-05-17', 'Whit Monday'),
  ('2027-10-03', 'German Unity Day'),
  ('2027-12-25', 'Christmas Day'),
  ('2027-12-26', 'Boxing Day')
on conflict (holiday_date) do nothing;

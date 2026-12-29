-- seed.sql -- seed reference data after migrations

insert into departments (name, code) values
  ('Computer Science', 'CSE'),
  ('Electronics', 'ECE'),
  ('Mechanical', 'ME'),
  ('Civil', 'CE')
on conflict (code) do nothing;

insert into routes (name, code, origin, destination, total_seats) values
  ('North Campus Loop', 'NCL', 'Main Gate', 'North Hostel', 40),
  ('South City Route', 'SCR', 'South Terminal', 'College Gate', 35),
  ('East Suburb Express', 'ESE', 'East Junction', 'West Campus', 30),
  ('Central Shuttle', 'CSH', 'Central Station', 'Library', 50)
on conflict (code) do nothing;

insert into fees (route_id, duration_months, amount_paise)
select r.id, 1, 15000 from routes r where r.code = 'NCL'
on conflict (route_id, duration_months) do nothing;
insert into fees (route_id, duration_months, amount_paise)
select r.id, 3, 40000 from routes r where r.code = 'NCL'
on conflict (route_id, duration_months) do nothing;
insert into fees (route_id, duration_months, amount_paise)
select r.id, 6, 75000 from routes r where r.code = 'NCL'
on conflict (route_id, duration_months) do nothing;

insert into fees (route_id, duration_months, amount_paise)
select r.id, 1, 12000 from routes r where r.code = 'SCR'
on conflict (route_id, duration_months) do nothing;
insert into fees (route_id, duration_months, amount_paise)
select r.id, 3, 33000 from routes r where r.code = 'SCR'
on conflict (route_id, duration_months) do nothing;
insert into fees (route_id, duration_months, amount_paise)
select r.id, 6, 62000 from routes r where r.code = 'SCR'
on conflict (route_id, duration_months) do nothing;

insert into fees (route_id, duration_months, amount_paise)
select r.id, 1, 10000 from routes r where r.code = 'ESE'
on conflict (route_id, duration_months) do nothing;
insert into fees (route_id, duration_months, amount_paise)
select r.id, 3, 28000 from routes r where r.code = 'ESE'
on conflict (route_id, duration_months) do nothing;
insert into fees (route_id, duration_months, amount_paise)
select r.id, 6, 52000 from routes r where r.code = 'ESE'
on conflict (route_id, duration_months) do nothing;

insert into fees (route_id, duration_months, amount_paise)
select r.id, 1, 8000 from routes r where r.code = 'CSH'
on conflict (route_id, duration_months) do nothing;
insert into fees (route_id, duration_months, amount_paise)
select r.id, 3, 22000 from routes r where r.code = 'CSH'
on conflict (route_id, duration_months) do nothing;
insert into fees (route_id, duration_months, amount_paise)
select r.id, 6, 40000 from routes r where r.code = 'CSH'
on conflict (route_id, duration_months) do nothing;

insert into stops (route_id, name, sequence)
select r.id, 'Main Gate', 1 from routes r where r.code = 'NCL'
on conflict do nothing;
insert into stops (route_id, name, sequence)
select r.id, 'North Hostel', 2 from routes r where r.code = 'NCL'
on conflict do nothing;
insert into stops (route_id, name, sequence)
select r.id, 'South Terminal', 1 from routes r where r.code = 'SCR'
on conflict do nothing;
insert into stops (route_id, name, sequence)
select r.id, 'College Gate', 2 from routes r where r.code = 'SCR'
on conflict do nothing;
insert into stops (route_id, name, sequence)
select r.id, 'East Junction', 1 from routes r where r.code = 'ESE'
on conflict do nothing;
insert into stops (route_id, name, sequence)
select r.id, 'West Campus', 2 from routes r where r.code = 'ESE'
on conflict do nothing;
insert into stops (route_id, name, sequence)
select r.id, 'Central Station', 1 from routes r where r.code = 'CSH'
on conflict do nothing;
insert into stops (route_id, name, sequence)
select r.id, 'Library', 2 from routes r where r.code = 'CSH'
on conflict do nothing;

insert into buses (route_id, bus_number, capacity)
select r.id, 'KA-01-AB-1001', 40 from routes r where r.code = 'NCL'
on conflict do nothing;
insert into buses (route_id, bus_number, capacity)
select r.id, 'KA-01-CD-2002', 35 from routes r where r.code = 'SCR'
on conflict do nothing;

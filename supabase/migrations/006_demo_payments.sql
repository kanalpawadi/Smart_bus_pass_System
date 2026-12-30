-- 006_demo_payments.sql
-- A stand-in for online payment until Razorpay is switched on: the app shows a dummy checkout,
-- and this records the payment and issues the pass through the same steps as a real one.
--
-- While students may call this, passes cost nothing. Before taking real money, run:
--   revoke execute on function public.pay_demo(uuid) from authenticated;

create function public.pay_demo(p_application_id uuid)
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_app public.applications;
  v_code text := left(replace(gen_random_uuid()::text, '-', ''), 14);
begin
  -- Only the student's own approved application, and only while there is a seat.
  v_app := public.prepare_payment(p_application_id, auth.uid());
  insert into public.payments (application_id, razorpay_order_id, amount_paise)
  values (v_app.id, 'order_demo_' || v_code, v_app.fee_paise);
  return public.confirm_payment('order_demo_' || v_code, 'pay_demo_' || v_code);
end $$;

revoke all on function public.pay_demo(uuid) from public, anon, authenticated;
grant execute on function public.pay_demo(uuid) to authenticated;

-- Loan terms from the Motion Adrenaline Loan Summary sheet (Business Debt Dashboard tab), updated 12/22/26.
-- Run after schema.sql. Safe to re-run: it updates rows by account name.
-- Edit balances, APRs and payments here or in Supabase → Table Editor → cfo_loans.
-- To make a balance follow Xero, put the exact Xero balance-sheet account name in xero_account
-- (the dashboard's "Liabilities in Xero" table lists those names).

insert into cfo_loans (account, category, balance, apr, apr_text, payment, maturity, notes) values
  ('Truist LOC 004 term out',                  'Loan / LOC',      179317.00,  7.75, '7.75%',  3957.72, '4/18/31', 'Termed out 3/4/26; confirm maturity year.'),
  ('Thread Capital (NC Rural)',                'Loan / LOC',      132921.31,  5.50, '5.50%',  3073.89, '10/7/30', 'Operating cash loan; confirm maturity year.'),
  ('Truist Enterprise Visa 0012 (incl. #7248)','Credit card',      82937.72,  0.00, '0.00%',     null, null,      'Frozen; 13-month payoff. Monthly payment not listed.'),
  ('WF LOC 3995',                              'Loan / LOC',       13674.33, 12.67, '12.67%',    null, null,      'Source interest shows $0 despite balance and APR.'),
  ('Melio credit line',                        'Loan / LOC',       13275.33,  6.50, '6.50%',     null, null,      'Variable rate; confirm actual rate.'),
  ('Amex 8001',                                'Credit card',      12086.58,  9.00, '9.00%',  1156.00, null,      'Closed; payoff agreement. Source interest formula is broken.'),
  ('WF 0934 (replaced 4229)',                  'Credit card',      10991.12, 29.00, '29.00%',    null, null,      'Source says paid monthly; $8k limit conflicts with balance.'),
  ('Ramp card',                                'Credit card',       7918.70,  null, null,        null, null,      'APR not listed.'),
  ('Gusto payroll loan',                       'Other liability',   5135.05,  null, null,        null, null,      'APR and payment not listed.'),
  ('open AP',                                  'Other liability',   1935.14,  null, null,        null, null,      'Open accounts payable; not necessarily interest-bearing.'),
  ('Truist Money Market',                      'Other liability',     10.00,  null, null,        null, null,      'Verify whether this $10 is debt.'),
  ('Navitas (Quail)',                          'Loan / LOC',           0.00, 10.00, '~10%',   1450.75, '3/16/26', 'Paid off 2/28/26.'),
  ('Ford Van',                                 'Loan / LOC',           0.00,  4.90, '4.90%',   705.23, null,      'Paid off; van sold.'),
  ('PPP loan #1',                              'Loan / LOC',           0.00,  1.00, '1.00%',   243.63, null,      'Zero balance; source retains prior payoff note.'),
  ('Amex 1001 (Platinum)',                     'Credit card',          0.00,  9.00, '9.00%',     0.00, null,      'Paid off; source interest references a different account.'),
  ('Amex 1003 (Plum)',                         'Credit card',          0.00,  9.00, '9.00%',   760.00, null,      'Zero balance; source retains $760 payment.'),
  ('WF 3340',                                  'Credit card',          0.00,  0.00, '0.00%',     null, null,      'Zero balance; introductory rate date should be confirmed.')
on conflict (account) do update set
  category = excluded.category, balance = excluded.balance, apr = excluded.apr, apr_text = excluded.apr_text,
  payment = excluded.payment, maturity = excluded.maturity, notes = excluded.notes, updated_at = now();

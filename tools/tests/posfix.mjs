// posfix.mjs — the made-up people of the Positions tests (test_POSITIONS0.mjs, test_POSACCESS.mjs). Titles only; no real
// person, mailbox or data. One fixture per built-in preset, plus the edge cases that decide access today.
//   row   = the gc_staff row          user = the people-list record (gc_kv "users")
//   ctx   = { seniorSetting, team, seniorEstimatorEmail }   want = the preset (and tier) Phase 1 must derive
export const D = '@grayco-cs.com';
const e = k => 'pos-' + k + D;
export const OWNER_ENV_EMAIL = e('ownerenv');
export const FIX = [
  { id: 'owner', row: { role: 'admin' }, user: { role: 'Admin', payType: 'owner', title: 'Owner 1' }, want: 'owner', tier: 'owner' },
  { id: 'admin_not_owner', row: { role: 'admin' }, user: { role: 'Admin' }, want: 'owner', tier: 'admin' },
  { id: 'owner_role_text', row: { role: 'Owner/Admin' }, user: { role: 'Admin' }, want: 'owner', tier: 'owner' },
  { id: 'owner_env', row: { role: 'staff' }, user: { role: 'Project Manager' }, email: OWNER_ENV_EMAIL, want: 'owner', tier: 'owner' },
  { id: 'office_manager', row: { role: 'staff', profile: 'office', payroll: true }, user: { role: 'Office Manager' }, want: 'office_manager' },
  { id: 'office_profile', row: { role: 'staff', profile: 'office' }, user: { role: 'Office' }, want: 'office' },
  { id: 'office_peoplelist', row: { role: 'staff' }, user: { role: 'Office Admin' }, want: 'office' },
  { id: 'office_role_col', row: { role: 'office' }, user: { role: 'Office' }, want: 'office' },
  { id: 'pm', row: { role: 'staff', profile: 'pm' }, user: { role: 'Project Manager' }, want: 'pm' },
  { id: 'pm_by_role', row: { role: 'staff' }, user: { role: 'Project Manager' }, want: 'pm' },
  { id: 'senior_pm', row: { role: 'staff', profile: 'pm' }, user: { role: 'Project Manager' }, ctx: { seniorSetting: { email: e('senior_pm') } }, want: 'senior_pm' },
  { id: 'apm', row: { role: 'staff', profile: 'apm' }, user: { role: 'Assistant PM', assistsPm: 'U-pm' }, want: 'apm' },
  { id: 'apm_approves', row: { role: 'staff', profile: 'apm' }, user: { role: 'Assistant PM' }, ctx: { team: { apmCanApprove: true } }, want: 'apm', extra: ['approvals.pmstep'] },
  { id: 'estimator', row: { role: 'staff', profile: 'estimator' }, user: { role: 'Estimator' }, want: 'estimator' },
  { id: 'senior_estimator', row: { role: 'staff', profile: 'estimator' }, user: { role: 'Estimator' }, ctx: { seniorEstimatorEmail: e('senior_estimator') }, want: 'senior_estimator' },
  { id: 'insurance_pm', row: { role: 'staff', profile: 'insurance' }, user: { role: 'Insurance Restoration PM' }, want: 'insurance_pm' },
  { id: 'senior_insurance_pm', row: { role: 'staff', profile: 'insurance' }, user: { role: 'Insurance Restoration PM' }, ctx: { team: { leadRoles: { insurancePm: { email: e('senior_insurance_pm') } } } }, want: 'senior_insurance_pm' },
  { id: 'mitigation_manager', row: { role: 'staff', profile: 'mitigation' }, user: { role: 'Mitigation Manager' }, want: 'mitigation_manager' },
  { id: 'superintendent', row: { role: 'staff', profile: 'super' }, user: { role: 'Superintendent' }, want: 'superintendent' },
  { id: 'field_supervisor', row: { role: 'staff', profile: 'field' }, user: { role: 'Field Supervisor' }, want: 'field_supervisor' },
  { id: 'crew_lead_by_role', row: { role: 'staff' }, user: { role: 'Crew Lead' }, want: 'field_supervisor' },
  { id: 'field_tech', row: { role: 'staff' }, user: { role: 'Field Technician' }, want: 'field_tech' },
  { id: 'env_tech', row: { role: 'staff' }, user: { role: 'Environmental Technician' }, want: 'env_tech' },
  { id: 'marketing_manager', row: { role: 'staff', active: false, profile: 'marketing', mkt_active: true }, user: { role: 'Marketing Manager' }, want: 'marketing_manager', tier: 'restricted' },
  { id: 'plain_staff', row: { role: 'staff' }, user: { role: 'Receptionist' }, want: 'staff' },
  { id: 'inactive_admin', row: { role: 'admin', active: false }, user: { role: 'Admin', payType: 'owner' }, want: '', tier: 'none' },
  { id: 'profile_overrides_office_title', row: { role: 'staff', profile: 'pm' }, user: { role: 'Office' }, want: 'pm' }
].map(f => {
  const email = f.email || e(f.id);
  const row = Object.assign({ email, name: 'Fixture ' + f.id, active: true, profile: null, payroll: false, mkt_active: false }, f.row);
  const user = Object.assign({ id: 'U-' + f.id, name: 'Fixture ' + f.id, email, active: true }, f.user);
  return Object.assign({}, f, { email, row, user, ctx: f.ctx || {}, tier: f.tier || 'staff' });
});
/* the people list all fixtures share (the seats' holders must be on it) */
export const USERS = FIX.map(f => f.user).concat([{ id: 'U-pm', name: 'Fixture assisted PM', email: e('assisted'), role: 'Project Manager', active: true }]);
export const STAFF = FIX.map(f => f.row);

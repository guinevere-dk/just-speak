const {evaluate, measure} = require('../../scripts/task026NativeRootGate.cjs');
const safeParent = () => ({schema:1,parentPresent:true,ownerMatches:true,reparse:false,leafPresent:false,unsafeWrite:false,measured:true});
test('a fully measured private parent passes only the parent gate, not staging authority', () => {
  expect(evaluate(safeParent())).toBe('PARENT_GATE_PASS_ONLY');
});
test.each([
  ['unsafeWrite',true,'PARENT_UNTRUSTED_WRITE_ACL'],
  ['ownerMatches',false,'PARENT_OWNER_REVIEW_REQUIRED'],
  ['reparse',true,'PARENT_REPARSE'],
  ['leafPresent',true,'APPROVED_ROOT_EXISTS'],
  ['measured',false,'NATIVE_MEASUREMENT_FAILED'],
  ['parentPresent',false,'APPROVED_PARENT_MISSING'],
])('native %s measurement blocks before claim', (key, value, reason) => {
  expect(evaluate({...safeParent(),[key as string]:value})).toBe(reason);
});
test('missing or incorrectly typed measurements cannot grant authority', () => {
  expect(evaluate({})).toBe('NATIVE_MEASUREMENT_INVALID');
  expect(evaluate({...safeParent(),unsafeWrite:'false'})).toBe('NATIVE_MEASUREMENT_INVALID');
});
test('no argument can request copy, root override, ACL changes or signing', () => {
  for(const arg of ['--run','--root','--fix-acl','--sign']) expect(measure([arg])).toEqual({reason:'ARGUMENT_REJECTED',rootCreated:false});
});

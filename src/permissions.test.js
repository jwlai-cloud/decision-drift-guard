import { test } from 'node:test';
import assert from 'node:assert/strict';
import { assertCanEditPage, assertCanEditProject, assertCanEditIssue, assertCanAddChildPage, assertIssuePermissions } from './permissions.js';

// Fake client: one canned JSON reply (or HTTP status) per product, recording the paths asked.
const fake = (reply) => {
  const paths = [];
  const respond = async (r) => {
    paths.push(r.value);
    if (reply.status) return { ok: false, status: reply.status, text: async () => 'no' };
    return { ok: true, status: 200, text: async () => JSON.stringify(reply) };
  };
  return { paths, requestJira: respond, requestConfluence: respond };
};

test('page edit right: update operation passes; read-only, other targets and errors refuse', async () => {
  await assertCanEditPage(fake({ operations: [{ operation: 'update', targetType: 'page' }] }), '7');
  await assertCanEditPage(fake({ operations: { results: [{ operation: 'update' }] } }), '7');
  await assert.rejects(assertCanEditPage(fake({ operations: [{ operation: 'read', targetType: 'page' }] }), '7', 'add guardrails from it'), /permission to edit this page to add guardrails from it/);
  await assert.rejects(assertCanEditPage(fake({ operations: [{ operation: 'update', targetType: 'blogpost' }] }), '7'), /permission/);
  await assert.rejects(assertCanEditPage(fake({}), '7'), /permission/);
  await assert.rejects(assertCanEditPage(fake({ status: 404 }), '7'), (e) => e.denied && /permission/.test(e.message)); // can't see it
  await assert.rejects(assertCanEditPage(fake({ status: 500 }), '7'), (e) => !e.denied && e.status === 500); // a failed check
});

test('project and work item edit rights use mypermissions as the user', async () => {
  const yes = fake({ permissions: { EDIT_ISSUES: { havePermission: true } } });
  await assertCanEditProject(yes, 'DDGD');
  assert.match(yes.paths[0], /mypermissions\?projectKey=DDGD&permissions=EDIT_ISSUES/);
  await assert.rejects(assertCanEditProject(fake({ permissions: { EDIT_ISSUES: { havePermission: false } } }), 'OPS'), /edit work items in project OPS/);
  await assert.rejects(assertCanEditProject(fake({ permissions: {} }), 'OPS'), /project OPS/);
  await assertCanEditIssue(yes, '10001');
  await assert.rejects(assertCanEditIssue(fake({ permissions: { EDIT_ISSUES: { havePermission: false } } }), '10001', 'mark it not a conflict'), /edit this work item to mark it not a conflict/);
});

test('a project check tells a refusal from a missing project and from a failed check', async () => {
  await assert.rejects(assertCanEditProject(fake({ permissions: { EDIT_ISSUES: { havePermission: false } } }), 'OPS'), (e) => e.denied === true);
  await assert.rejects(assertCanEditProject(fake({ status: 404 }), 'NOPE'), (e) => !e.denied && e.status === 404);
  await assert.rejects(assertCanEditProject(fake({ status: 429 }), 'OPS'), (e) => !e.denied && e.status === 429);
});

test('adding an exception draft needs "create" on the page itself, not just edit or a create of something else', async () => {
  await assertCanAddChildPage(fake({ operations: { results: [{ operation: 'read', targetType: 'page' }, { operation: 'create', targetType: 'page' }] } }), '7');
  await assert.rejects(assertCanAddChildPage(fake({ operations: [{ operation: 'update', targetType: 'page' }, { operation: 'create', targetType: 'comment' }] }), '7'), (e) => e.denied && e.message === "You need permission to add pages in the decision page's space (an exception draft is one).");
  await assert.rejects(assertCanAddChildPage(fake({ status: 403 }), '7'), (e) => e.denied);
  await assert.rejects(assertCanAddChildPage(fake({ status: 404 }), '7'), (e) => e.denied);
  await assertCanAddChildPage(fake({ operations: [{ operation: 'create' }] }), '7'); // no targetType: a page op
  await assert.rejects(assertCanAddChildPage(fake({ status: 503 }), '7'), (e) => !e.denied && e.status === 503);
});

test('several work item rights are checked in one call and the missing ones are named', async () => {
  const both = fake({ permissions: { ASSIGN_ISSUES: { havePermission: true }, ADD_COMMENTS: { havePermission: true } } });
  await assertIssuePermissions(both, '10001', ['ASSIGN_ISSUES', 'ADD_COMMENTS'], 'x');
  assert.match(both.paths[0], /permissions=ASSIGN_ISSUES%2CADD_COMMENTS|permissions=ASSIGN_ISSUES,ADD_COMMENTS/);
  await assert.rejects(
    assertIssuePermissions(fake({ permissions: { ASSIGN_ISSUES: { havePermission: false }, ADD_COMMENTS: { havePermission: true } } }), '10001', ['ASSIGN_ISSUES', 'ADD_COMMENTS'], 'request an exception'),
    (e) => e.denied && /request an exception \(missing: ASSIGN_ISSUES\)/.test(e.message),
  );
});

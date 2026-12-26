import assert from 'node:assert/strict';
import { test } from 'node:test';
import { compare, cvSkills, jobSkills } from '../server/match.ts';

const names = (text: string) => jobSkills(text).map((s) => s.name);

test('separates required from nice-to-have skills', () => {
  const skills = jobSkills('Requirements:\n- React and TypeScript\n- SQL\n\nNice to have:\n- Docker\n\nResponsibilities:\n- Write unit tests');
  const required = (n: string) => skills.find((s) => s.name === n)?.required;
  assert.equal(required('React'), true);
  assert.equal(required('Docker'), false);
  assert.equal(required('Unit testing'), true);
});

test('an inline "is a plus" only softens its own sentence', () => {
  const skills = jobSkills('You know Python well. Kubernetes is a plus.');
  assert.deepEqual(skills.map((s) => [s.name, s.required]), [['Python', true], ['Kubernetes', false]]);
});

test('does not confuse similar names', () => {
  assert.deepEqual(names('Strong JavaScript'), ['JavaScript']);
  assert.deepEqual(names('Experience in C++ and C#'), ['C++', 'C#']);
  assert.deepEqual(names('Build with Node.js.'), ['Node.js']);
  assert.deepEqual(names('We go to market fast and you will excel. Excel at your job. R&D team.'), []);
  assert.deepEqual(names('Go, R, and Excel'), ['Go', 'R', 'Excel']);
});

test('a framework on the CV shows its language', () => {
  assert.ok(cvSkills('Built APIs in Django with PostgreSQL').includes('Python'));
  assert.ok(cvSkills('Built APIs in Django with PostgreSQL').includes('SQL'));
});

test('required skills count double', () => {
  const m = compare('React developer', 'Requirements:\n- React\n- Python\nNice to have:\n- Docker');
  assert.deepEqual(m.matched.map((s) => s.name), ['React']);
  assert.deepEqual(m.missing.map((s) => s.name), ['Python', 'Docker']);
  assert.equal(m.score, 40);
});

test('a description with no known skills scores zero without failing', () => {
  assert.deepEqual(compare('React', 'Join us!'), { matched: [], missing: [], score: 0 });
});

test('ignores employer background, unless that is all there is', () => {
  assert.deepEqual(names('About us\nTools for our logistics team.\n\nRequirements:\n- Python\n\nBenefits:\n- Onboarding budget'), ['Python']);
  assert.deepEqual(names('About the role\nYou will write Python.'), ['Python']);
});

test('a plain line naming a skill is not mistaken for a heading', () => {
  const skills = jobSkills('Requirements\nPython\nNice to have\nExperience with GraphQL\nDocker');
  assert.deepEqual(skills.map((s) => [s.name, s.required]), [['Python', true], ['GraphQL', false], ['Docker', false]]);
});

test('one of several alternatives is enough', () => {
  const missing = (cv: string, job: string) => compare(cv, job).missing.map((s) => s.name);
  assert.deepEqual(missing('Tableau', 'Power BI or Tableau'), []);
  assert.equal(compare('Tableau', 'Power BI or Tableau').score, 100);
  assert.deepEqual(missing('Azure', 'Cloud experience (AWS, Azure, or GCP) and Docker'), ['Docker']);
  assert.deepEqual(missing('Python', 'Power BI or Tableau').sort(), ['Power BI', 'Tableau']);
  assert.deepEqual(missing('Tableau', 'Power BI and Tableau'), ['Power BI']);
  assert.deepEqual(missing('Python', 'Strong Python, Django or Flask').sort(), ['Django', 'Flask']);
  assert.deepEqual(missing('Python, Flask', 'Strong Python, Django or Flask'), []);
  assert.deepEqual(missing('Tableau', 'Power BI or Tableau.\nDaily work in Power BI.'), ['Power BI']);
});

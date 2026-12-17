const { test } = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '../src/verona-player-ib-0.2.html'), 'utf8');
const script = html.split('<script>')[1].split('</script>')[0];
const definition = {
  package: 'pkg', folder: 'demo', task: 'T', scope: 'A', item: 'Item', runtimeVersion: '9.9.0'
};
const subForm = '/test=A/item=Item/task=T';
const answer = {
  id: 'VAR%2D1', subForm, value: 0, status: 'VALUE_CHANGED'
};
const state = {
  componentsState: { [`${subForm}/page=P`]: { textValue: 'Text', selected: true } },
  variables: { [subForm]: { var1: { name: 'VAR-1', type: 'integer', value: 7 } } },
  presenterState: { [subForm]: {} },
  taskNavigatorState: { A: { itemName: 'Item', taskName: 'T' } },
  incidents: {},
  calculators: {},
  statemachines: {},
  taskResults: {}
};

// Exercise the real inline player between a host and a mock runtime. No external runtime required.
function player() {
  const events = {};
  const reports = [];
  const commands = [];
  const polls = [];
  let frame;
  function makeFrame() {
    return {
      contentWindow: { postMessage: raw => commands.push(JSON.parse(raw)) },
      cloneNode: makeFrame,
      replaceWith: next => { frame = next; },
      addEventListener(type, cb) { this[type] = cb; }
    };
  }
  frame = makeFrame();
  const parent = { postMessage: data => reports.push(data) };
  const doc = {
    addEventListener() {},
    dispatchEvent() {},
    querySelector: () => ({ innerText: '{}' }),
    getElementById: id => (id === 'ib-runtime-host' ? frame : {})
  };
  const config = { variables: [{ name: 'VAR-1', type: 'integer', value: 42 }] };
  vm.runInNewContext(script, {
    document: doc,
    window: { parent, addEventListener: (type, cb) => { events[type] = cb; } },
    CustomEvent: class {},
    fetch: async () => ({ ok: true, json: async () => structuredClone(config) }),
    setInterval: cb => polls.push(cb)
  });
  return {
    commands,
    reports,
    request: (sessionId, requestId, source = parent) => events.message({
      source, data: { type: 'iqbReplaySnapshotRequest', sessionId, requestId }
    }),
    poll: () => polls.forEach(cb => cb()),
    start: async (dataParts, unit = definition) => {
      events.message({
        source: parent,
        data: {
          type: 'vopStartCommand', unitDefinition: JSON.stringify(unit), sessionId: 'session', unitState: { dataParts }
        }
      });
      const source = frame.contentWindow;
      frame.load();
      await new Promise(resolve => { setImmediate(resolve); });
      return () => events.message({ source, data: JSON.stringify({ eventType: 'getTasksStateReturn', state }) });
    }
  };
}

test('round trip keeps IQB variables and preloads component state before starting', async () => {
  const app = player();
  const report = await app.start({});
  report();
  const { dataParts } = app.reports[0].unitState;
  assert.deepEqual(JSON.parse(dataParts.variables), [{ ...answer, value: 7 }]);
  assert.deepEqual(JSON.parse(dataParts.ibTaskState), { definition, state });
  await app.start(dataParts);
  assert.deepEqual(app.commands.slice(-3).map(c => c.eventType), ['addItem', 'preloadTasksState', 'startTask']);
  assert.deepEqual(app.commands.at(-2).state, state);
  report();
  assert.equal(app.reports.length, 1, 'stale frame response ignored');
});

test('a late poll cannot acknowledge a final save from a different frame or session', async () => {
  const app = player();
  const report = await app.start({});
  app.poll();
  app.request('foreign', 'old');
  app.request('session', 'other', {});
  app.request('session', 'final');
  assert.equal(app.commands.filter(c => c.eventType === 'getTasksState').length, 2);
  report();
  assert.equal(app.reports[0].snapshotRequestId, undefined);
  report();
  assert.equal(app.reports[1].snapshotRequestId, 'final');
  assert.ok(app.reports[1].unitState.dataParts.ibTaskState);
});

test('accepts a single matching integer, including zero, with the original ID encoding', async () => {
  const app = player();
  await app.start({ variables: JSON.stringify([answer]) });
  assert.equal(app.commands.at(-2).itemConfig.variables[0].value, 0);
});

test('ignores ambiguous, foreign or invalid legacy variables', async () => {
  const app = player();
  const invalid = [[answer, answer], [{ ...answer, subForm: '/other' }], [{ ...answer, value: '7' }],
    [{ ...answer, status: 'NOT_REACHED' }], [{ ...answer, value: 2.5 }]];
  await invalid.reduce(async (previous, records) => {
    await previous;
    await app.start({ variables: JSON.stringify(records) });
    assert.equal(app.commands.at(-2).itemConfig.variables[0].value, 42);
  }, Promise.resolve());
});

test('invalid snapshots never start the task or allow polling to overwrite the input', async () => {
  const bad = ['{', JSON.stringify({ definition, state: {} }),
    JSON.stringify({ definition: { ...definition, folder: 'other' }, state }),
    JSON.stringify({ definition, state: { ...state, componentsState: { '/foreign': {} } } })];
  await Promise.all(bad.map(async ibTaskState => {
    const app = player();
    await app.start({ ibTaskState, variables: JSON.stringify([answer]) });
    app.poll();
    assert.equal(app.reports[0].code, 'invalid-task-state');
    assert.deepEqual(app.commands.map(c => c.eventType), ['setUserId']);
  }));
});

test('leaves other runtimes on their existing variables-only path', async () => {
  const app = player();
  const report = await app.start({ variables: JSON.stringify([answer]) }, { ...definition, runtimeVersion: 'other' });
  assert.equal(app.commands.at(-2).itemConfig.variables[0].value, 42);
  report();
  assert.deepEqual(Object.keys(app.reports[0].unitState.dataParts), ['variables']);
});

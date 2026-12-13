const {test} = require('node:test');
const assert = require('node:assert/strict');
const load = require('./support/local.cjs').local();
const {puzzles} = load('src/lib/puzzles');
const {cardLayout,fileName,pngSize,textWidth} = load('src/lib/cardLayout');
test('every card has a chart, readable answers and safe margins at full square and portrait resolution', () => {
  for (const shape of ['portrait','square']) for (const p of puzzles) {
    const c = cardLayout(p.id,shape);
    assert.equal(c.width,1080);
    assert.equal(c.height,shape==='portrait'?1920:1080);
    assert.ok(c.graphBottom-c.graphTop>=90,p.id+' graph height '+(c.graphBottom-c.graphTop));
    for (const line of c.title) assert.ok(textWidth(line,c.titleSize)<=c.space,p.id);
    for (const line of c.facts) assert.ok(textWidth(line,c.detailSize)<=c.space,p.id);
    for (const row of c.options) {
      assert.ok(row.size>=27,p.id);
      assert.ok(row.y + c.optionHeight < c.height-130);
      assert.ok(textWidth(row.label,row.size)<c.space-140);
    }
    assert.ok(c.points.every(pt => pt.y >= c.graphTop-1 && pt.y <= c.graphBottom+1 && pt.x>c.inset && pt.x<c.width-c.inset));
    assert.doesNotMatch(JSON.stringify(c),/feedback|correct|explanation|calculation|private-trade/);
    assert.equal(fileName(p.id,shape),'PipWise-'+p.id+'-'+shape+'.png');
  }
  assert.throws(()=>cardLayout('private-trade','portrait'));
});
test('PNG dimensions are read from encoded bytes',()=>{
  const bytes = Buffer.from('89504e470d0a1a0a0000000d494844520000043800000780','hex');
  const size = pngSize(bytes.toString('base64'));
  assert.equal(size.width,1080);
  assert.equal(size.height,1920);
  assert.throws(()=>pngSize('not a png'));
});
test('manual and timed presentation reuse printed order, hide choices before reveal and never submit an answer', () => {
  const {presentationFrame} = load('src/lib/presentation');
  const {startPuzzle,emptyPractice} = load('src/lib/practiceLog');
  const log = startPuzzle(emptyPractice,puzzles[0]);
  const json = JSON.stringify(log);
  const frame = elapsed => presentationFrame('PW21',elapsed,log);
  assert.equal(frame(0).answer,undefined);
  assert.equal(frame(7999).answer,undefined);
  assert.equal(frame(8000).answer.label,'−$0.23');
  assert.equal(frame(13999).answer.letter,'C');
  assert.equal(frame(14000).puzzle.id,'PW51');
  assert.equal(frame(19999).answer,undefined);
  assert.equal(frame(20000).finished,true);
  assert.equal(frame(20000).question,'What’s your answer — A, B or C?');
  assert.equal(JSON.stringify(log),json);
  log.attempts.PW21.order.reverse();
  assert.equal(frame(8000).answer.letter,'A');
});
test('rendered public SVG contains the three choices without solution annotations or private fields',()=>{
  const React = require('react');
  const {renderToStaticMarkup} = require('react-dom/server');
  const {PublicCard} = require('./support/local.cjs').local({
    react:React,
    'react-native-svg':{__esModule:true,default:'svg',Line:'line',Rect:'rect',Circle:'circle',
      Text:({children,...props})=>{
        assert.equal(typeof children,'string','Android SVG positions separate text runs independently');
        return React.createElement('text',props,children);
      }},
  })('src/components/PublicCard');
  for (const p of puzzles) for (const shape of ['square','portrait']) {
    const svg = renderToStaticMarkup(React.createElement(PublicCard, { code:p.id, size:1080, shape, privateNote:'unrelated-private-note' }));
    assert.match(svg, shape==='square'?/viewBox="0 0 1080 1080"/:/viewBox="0 0 1080 1920"/);
    assert.doesNotMatch(svg,/unrelated-private-note|correct|feedback|solution|data-answer/);
    assert.ok(!svg.includes(p.explanation));
    assert.ok(svg.includes('Simulated exercise · '+p.id));
    assert.ok(svg.includes('Play in Analyse · Enter '+p.id));
    assert.equal((svg.match(/<circle/g)||[]).length,p.chart.values.length);
    for (const option of p.choices) assert.ok(svg.includes(option.label.replaceAll('&','&amp;')));
  }
});

test('Android and Retina exports validate the actual IHDR dimensions and only share an approved public code',async()=>{
  const {local} = require('./support/local.cjs');
  const imports = {
    'expo-file-system':{Paths:{cache:'disposable'},File:class {
      constructor(parent,name){this.uri=parent+'/'+name;}
      create(){}
      async write(data){assert.ok(data.startsWith('iVBORw0KGgo'));}
    }},
    'react-native':{ PixelRatio:{get:()=>3}, Platform:{OS:'ios'}, Share:{share:async data=>{shared.push(data);}} },
  };
  const shared = [];
  const raw = Buffer.from('89504e470d0a1a0a0000000d494844520000043800000780','hex').toString('base64');
  const {cardPNG,exportCard} = local(imports)('src/lib/cardExport');
  for (const os of ['ios','android']) {
    imports['react-native'].Platform.OS=os;
    let requested;
    const data = await cardPNG({toDataURL(callback,size){requested=size;callback(raw);}},'portrait');
    assert.equal(requested.width,os==='ios'?360:1080);
    assert.equal(requested.height,os==='ios'?640:1920);
    assert.equal(data,raw);
  }
  await assert.rejects(cardPNG({toDataURL(callback){callback(raw);}},'square'),/full size/);
  imports['react-native'].Platform.OS='ios';
  await assert.rejects(exportCard(raw,'private-trade','portrait','share'));
  assert.equal(shared.length,0);
  await exportCard(raw,'PW21','portrait','share');
  assert.equal(shared.length,1);
  assert.equal(shared[0].url,'disposable/PipWise-PW21-portrait.png');
  assert.doesNotMatch(shared[0].message,/correct|0.23|private/);
});

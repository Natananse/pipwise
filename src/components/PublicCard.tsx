import React from 'react';
import Svg, { Circle, Line, Rect, Text as SvgText } from 'react-native-svg';
import { cardLayout, type CardShape } from '../lib/cardLayout';

/** Artwork takes an allowlisted code only. No screenshot or private screen data. */
export function PublicCard({ code, shape, size, svgRef }: {
  code: string; shape: CardShape; size: number; svgRef?: React.RefObject<Svg | null>;
}) {
  const layout = cardLayout(code,shape);
  const { p, title, facts, titleSize, detailSize, titleStart, factsStart, graphTop, graphBottom,
    inset, space, width, height, optionHeight, options, points, tall } = layout;
  return <Svg ref={svgRef} width={size} height={size * height / width} viewBox={`0 0 ${width} ${height}`} fontFamily="sans-serif" aria-hidden>
    <Rect width={width} height={height} fill="#17211D" />
    <Rect x={inset} y={tall ? 89 : 70} width={52} height={52} rx={17} fill="#C8F169" />
    <SvgText x={inset+13} y={tall ? 129 : 110} fontSize={38} fill="#17211D" fontWeight="bold">P</SvgText>
    <SvgText x={inset+72} y={tall ? 131 : 110} fontSize={42} fontWeight="bold" fill="white">PipWise</SvgText>
    {/* Keep each anchored label in one native text run, including the public code. */}
    <SvgText x={width-inset} y={tall ? 128 : 108} fontSize={31} textAnchor="end" fill="#D6E3DA">{`Simulated exercise · ${p.id}`}</SvgText>
    {title.map((line,i) => <SvgText key={'t'+i} x={inset} y={titleStart + i*titleSize*1.2} fontSize={titleSize} fontWeight="bold" fill="white">{line}</SvgText>)}
    {facts.map((line,i) => <SvgText key={'f'+i} x={inset} y={factsStart + i*detailSize*1.24} fontSize={detailSize} fill="#DBE7E1">{line}</SvgText>)}
    <Rect x={inset} y={graphTop-26} width={space} height={graphBottom-graphTop+52} rx={22} fill="#25352F" />
    {[0,.33,.66,1].map(k => <Line key={k} x1={inset+12} x2={width-inset-12} y1={graphTop+k*(graphBottom-graphTop)} y2={graphTop+k*(graphBottom-graphTop)} stroke="#577166" strokeWidth={2} strokeDasharray="8 12" />)}
    {points.slice(1).map((pt,i) => <Line key={i} x1={points[i].x} y1={points[i].y} x2={pt.x} y2={pt.y}
      stroke={p.chart.range ? '#D6E3DA' : pt.y <= points[i].y ? '#70EDC2' : '#FFA098'} strokeWidth={12} strokeLinecap="round"
      strokeDasharray={p.chart.hypotheticalAfter !== undefined && i >= p.chart.hypotheticalAfter ? '18 24' : undefined} />)}
    {points.map((pt,i) => <Circle key={i} cx={pt.x} cy={pt.y} r={i === 0 || i === points.length-1 ? 13 : 7} fill="white" />)}
    <SvgText x={inset} y={graphBottom+(tall ? 91 : 62)} fontSize={tall ? 38 : 28} fill="white">{p.chart.start}</SvgText>
    <SvgText x={width-inset} y={graphBottom+(tall ? 91 : 62)} fontSize={tall ? 38 : 28} textAnchor="end" fill="white">{p.chart.end}</SvgText>
    {options.map(row => <React.Fragment key={row.letter}>
      <Rect x={inset} y={row.y} width={space} height={optionHeight} rx={24} fill="#F4F6F1" />
      <SvgText x={inset+35} y={row.y+optionHeight*.5+row.size*.34} fontSize={row.size} fontWeight="bold" fill="#165A40">{row.letter}</SvgText>
      <SvgText x={inset+115} y={row.y+optionHeight*.5+row.size*.34} fontSize={row.size} fontWeight="bold" fill="#17211D">{row.label}</SvgText>
    </React.Fragment>)}
    <SvgText x={width/2} y={height-(tall ? 133 : 91)} textAnchor="middle" fontWeight="bold" fontSize={tall ? 38 : 32} fill="#C8F169">{`Play in Analyse · Enter ${p.id}`}</SvgText>
  </Svg>;
}

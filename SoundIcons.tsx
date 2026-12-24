// Household icons Phosphor does not have: a ceiling fan, a desk fan and a wall
// vent. Drawn on Phosphor's 256 grid, with its duotone habit of a soft fill
// under a 16-unit line, so they sit beside the other soundscape icons.

import React from 'react';
import Svg, { Circle, G, Path, Rect } from 'react-native-svg';
import type { IconProps } from 'phosphor-react-native';
import { DECORATIVE_SVG_PROPS } from './AmbientUI';

const TINT = 0.2;

function Frame({ size = 24, color = '#fff', children }: IconProps & { children: React.ReactNode }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 256 256" fill="none" {...DECORATIVE_SVG_PROPS}>
      <G stroke={color as string} strokeWidth={16} strokeLinecap="round" strokeLinejoin="round">
        {children}
      </G>
    </Svg>
  );
}

// Seen from below and to the side: a rod, a motor, and blades either way.
export function CeilingFanIcon(props: IconProps) {
  const color = (props.color ?? '#fff') as string;
  return (
    <Frame {...props}>
      <Path d="M88 32 H168 M128 32 V96" />
      <Path d="M100 116 C72 96 40 96 20 112 C36 136 72 140 100 128 Z" fill={color} fillOpacity={TINT} />
      <Path d="M156 116 C184 96 216 96 236 112 C220 136 184 140 156 128 Z" fill={color} fillOpacity={TINT} />
      <Path d="M100 96 H156 V132 C156 148 144 156 128 156 C112 156 100 148 100 132 Z" fill={color} fillOpacity={TINT} />
      <Path d="M112 188 H144 M96 216 H160" opacity={0.6} />
    </Frame>
  );
}

// A round cage on a stand.
export function DeskFanIcon(props: IconProps) {
  const color = (props.color ?? '#fff') as string;
  const blade = 'M128 92 C116 74 118 52 134 44 C150 54 148 78 128 92 Z';
  return (
    <Frame {...props}>
      <Circle cx={128} cy={96} r={72} fill={color} fillOpacity={TINT} />
      {[0, 120, 240].map(turn => (
        <Path key={turn} d={blade} transform={`rotate(${turn} 128 96)`} strokeWidth={12} />
      ))}
      <Path d="M128 168 V220 M84 220 H172" />
    </Frame>
  );
}

// A slatted grille with air leaving it.
export function VentIcon(props: IconProps) {
  const color = (props.color ?? '#fff') as string;
  return (
    <Frame {...props}>
      <Rect x={32} y={36} width={192} height={112} rx={14} fill={color} fillOpacity={TINT} />
      <Path d="M64 72 H192 M64 112 H192" />
      <Path d="M80 180 C68 194 92 206 80 222 M128 180 C116 194 140 206 128 222 M176 180 C164 194 188 206 176 222" />
    </Frame>
  );
}

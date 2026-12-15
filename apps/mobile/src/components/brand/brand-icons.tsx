import React from 'react';
import Svg, { Path } from 'react-native-svg';

/** Material Symbols (filled) glyphs used by the Stitch splash / welcome screen. */
const PATHS = {
  dentistry:
    'M680-875q66 0 113 47t47 113q0 11-1.5 29.5T834-643l-55 403q-5 38-34.5 62T677-154q-23 0-42.5-10T602-192L495-348q-2-4-6.5-5.5T479-355q-4 0-16 9L359-195q-14 20-34.5 30.5T281-154q-38 0-67-24.5T180-241l-54-402q-3-24-4.5-42.5T120-715q0-66 47-113t113-47q36 0 57.5 9.5T379-845q20 11 42.5 20.5T480-815q36 0 58.5-9.5T581-845q20-11 42-20.5t57-9.5Z',
  verifiedUser:
    'm438-338 226-226-57-57-169 169-84-84-57 57 141 141Zm42 258q-139-35-229.5-159.5T160-516v-244l320-120 320 120v244q0 152-90.5 276.5T480-80Z',
  arrowForward: 'M647-440H160v-80h487L423-744l57-56 320 320-320 320-57-56 224-224Z',
} as const;

export type BrandIconName = keyof typeof PATHS;

export function BrandIcon({
  name,
  size = 24,
  color,
}: {
  name: BrandIconName;
  size?: number;
  color: string;
}) {
  return (
    <Svg width={size} height={size} viewBox="0 -960 960 960" accessible={false}>
      <Path d={PATHS[name]} fill={color} />
    </Svg>
  );
}

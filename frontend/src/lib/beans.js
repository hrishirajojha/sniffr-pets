// pink bean paws, drawn in code: a seamless tile and a single paw (selected chips)
const SHAPES = "<circle cx='24' cy='41' r='13'/><circle cx='41' cy='28' r='14'/><circle cx='61' cy='28' r='14'/><circle cx='78' cy='41' r='13'/><rect x='19' y='36' width='64' height='60' rx='21'/>";
const paw = (o = 0.9) => `<g fill='#9A5B3C' stroke='#9A5B3C' stroke-width='3'>${SHAPES}</g><g fill='#fff'>${SHAPES}</g>`
  + `<g fill='#F28A9B' opacity='${o}'><ellipse cx='24' cy='40' rx='5.500' ry='7.500' transform='rotate(-24 24 40)'/><ellipse cx='41' cy='27' rx='6' ry='8' transform='rotate(-8 41 27)'/><ellipse cx='61' cy='27' rx='6' ry='8' transform='rotate(8 61 27)'/><ellipse cx='78' cy='40' rx='5.500' ry='7.500' transform='rotate(24 78 40)'/>`
  + "<path d='M51 50c11 0 20 8 20 17 0 8-7 10-13 8-3-1-5-2-7-2s-4 1-7 2c-6 2-13 0-13-8 0-9 9-17 20-17z'/></g>"
  + "<g fill='#F7B3BE' opacity='.85'><ellipse cx='39' cy='24' rx='2.500' ry='3.500'/><ellipse cx='59' cy='24' rx='2.500' ry='3.500'/><ellipse cx='45' cy='58' rx='6' ry='4'/></g>";
const uri = (svg) => `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
const SPOTS = [[30, 24, -16, 0.95, 0.92], [250, 70, 20, 0.9, 0.78], [124, 208, 8, 1, 0.86], [318, 288, -24, 0.9, 0.95], [26, 318, 30, 0.85, 0.74]];

export const BEAN_TILE = uri(`<svg xmlns='http://www.w3.org/2000/svg' width='440' height='440'><rect width='440' height='440' fill='#FFFAF8'/>${SPOTS.map(([x, y, r, s, o]) => `<g transform='translate(${x} ${y}) rotate(${r} 50 50) scale(${s})'>${paw(o)}</g>`).join("")}</svg>`);
export const BEAN_PAW = uri(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='6 10 90 90'>${paw()}</svg>`);

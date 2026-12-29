// How the cards of the photo drum and the letters of the title are painted.

export const vertex = `
uniform vec2 size;
uniform float bend;              // how tightly a card curves around the drum
out vec2 at;
out float facing, depth;
void main() {
  vec2 p = position.xy * size;
  float a = p.x * bend;
  vec3 pos = bend > .001 ? vec3(sin(a) / bend, p.y, (cos(a) - 1.) / bend) : vec3(p, 0.);
  gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(pos, 1.);
  at = vec2(position.x + .5, .5 - position.y);
  facing = normalize(mat3(modelMatrix) * vec3(sin(a), 0., cos(a))).z;
  depth = gl_Position.w;
}`;

export const cardFragment = `
in vec2 at;
in float facing, depth;
uniform sampler2D picture;
uniform vec2 size, haze;         // haze: the depths where a card starts and ends fading
uniform float strength;
out vec4 color;
void main() {
  vec4 texel = texture(picture, at);
  vec2 q = abs((at - .5) * size) - size * .5 + .09;
  float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .09;
  float edge = clamp(.5 - d / fwidth(d), 0., 1.);
  // Cards seen from behind are pale, as if the sky shone through them.
  vec3 paint = gl_FrontFacing ? texel.rgb * (.78 + .26 * max(facing, 0.)) : mix(texel.rgb, vec3(.8, .92, 1.), .55);
  float rim = smoothstep(.022, .0, -d) * (gl_FrontFacing ? .35 : .15);
  float a = edge * strength * (1. - smoothstep(haze.x, haze.y, depth));
  color = vec4(min(paint + rim, 1.) * a, a);
}`;

export const letterFragment = `
in vec2 at;
uniform sampler2D picture;       // the letter's shape
uniform sampler2D fillA, fillB;  // the photo in the title, and the one coming next
uniform vec4 place;              // where this letter sits in the whole word: x, y, width, height
uniform vec4 frameA, frameB;     // the part of each photo behind the word: x, y, width, height
uniform float change;            // 0 to 1, from the first photo to the next
uniform float strength;
uniform vec3 ink;
uniform bool front;              // the letter's face, which shows the photos, or its slim edge
out vec4 color;
void main() {
  vec3 paint = ink;
  if (front) {
    vec2 spot = place.xy + at * place.zw;
    // The next photo washes in softly from the left.
    float wash = smoothstep(0., 1., change * 2. - spot.x);
    paint = mix(texture(fillA, frameA.xy + spot * frameA.zw).rgb, texture(fillB, frameB.xy + spot * frameB.zw).rgb, wash);
    // White and pale parts would vanish into the sky, so they turn blue. Strong colours stay, a little deeper.
    float light = dot(paint, vec3(.3, .59, .11)), top = max(paint.r, max(paint.g, paint.b));
    float pale = smoothstep(.35, .8, light) * (1. - smoothstep(.25, .6, (top - min(paint.r, min(paint.g, paint.b))) / max(top, .01)));
    paint = max(mix(vec3(light), pow(paint, vec3(1.2)), 1.25), 0.) * mix(1., .8, smoothstep(.45, .9, light));
    paint = mix(paint, mix(vec3(.03, .3, .68), vec3(.13, .52, .93), light), pale * .88);
  }
  float a = texture(picture, at).a * strength;
  color = vec4(paint * a, a);
}`;

// Progressive enhancement: the complete static heading remains the default.
(() => {
  const heading = document.querySelector('main h1');
  const sentence = heading?.nextElementSibling;
  const button = document.querySelector('#boarding-form button');
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  if (!heading || !sentence || !button || motion.matches || !heading.animate || window.performance.now() > 1000) return;
  const text = heading.textContent;
  const originalHeight = heading.getBoundingClientRect().height;
  const fragment = document.createDocumentFragment();
  const letters = [];
  for (const part of text.split(/(\s+)/)) {
    if (/^\s+$/.test(part)) { fragment.append(document.createTextNode(part)); continue; }
    if (!part) continue;
    const word = document.createElement('span');
    word.className = 'headline-word';
    word.setAttribute('aria-hidden','true');
    for (const char of [...part]) {
      const letter = document.createElement('span');
      letter.className = 'headline-letter';
      letter.textContent = char;
      word.append(letter);
      letters.push(letter);
    }
    fragment.append(word);
  }
  const animations = [];
  try {
    heading.setAttribute('aria-label',text);
    heading.replaceChildren(fragment);
    if (Math.abs(heading.getBoundingClientRect().height-originalHeight)>1) { heading.textContent=text;heading.removeAttribute('aria-label');return; }
    const easing = window.getComputedStyle(document.documentElement).getPropertyValue('--motion-ease').trim();
    const duration = 200;
    const stagger = Math.min(30, 720 / Math.max(1,letters.length-1));
    letters.forEach((letter,i) => animations.push(letter.animate(
      [{opacity:0,transform:'translateY(8px)',filter:'blur(2px)'},{opacity:1,transform:'none',filter:'none'}],
      {duration,delay:i*stagger,easing,fill:'backwards'}
    )));
    const end = (letters.length-1)*stagger+duration;
    animations.push(sentence.animate([{opacity:0,transform:'translateY(4px)'},{opacity:1,transform:'none'}],
      {duration:140,delay:end,easing,fill:'backwards'}));
    animations.push(button.animate([{opacity:0,transform:'translateY(4px)'},{opacity:1,transform:'none'}],
      {duration:140,delay:end+140,easing,fill:'backwards'}));
    const cleanup=()=>{for(const animation of animations)animation.cancel();heading.textContent=text;heading.removeAttribute('aria-label')};
    // Restore original DOM and wrapping once the single entry animation has finished.
    Promise.allSettled(animations.map(animation=>animation.finished)).then(cleanup);
    motion.addEventListener('change',event=>{if(event.matches)cleanup()},{once:true});
  } catch {
    for (const animation of animations) animation.cancel();
    heading.textContent=text;
    heading.removeAttribute('aria-label');
  }
})();

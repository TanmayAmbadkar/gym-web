let serial = 0;
/** Turns typed code into a function by running it as a script element, so it works where eval is blocked. */
export function compile(src) {
  const key = `__gymweb${++serial}`;
  let err = null;
  const on = (e) => {
    err = e.message.replace(/^Uncaught /, '').replace(/Failed to execute 'append' on '\w+': /, '');
    e.preventDefault();
  };
  addEventListener('error', on);
  const s = document.createElement('script');
  s.textContent = `{\n${src}\n;window.${key} = policy;\n}`;
  document.head.append(s);
  s.remove();
  removeEventListener('error', on);
  const fn = window[key];
  delete window[key];
  if (typeof fn !== 'function')
    throw new Error(
      err || 'Define a function named policy. If you did, this site blocks inline scripts.',
    );
  return fn;
}

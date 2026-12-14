# Security

CamoMesh runs entirely in the browser. Models are read, painted and saved on the user's own computer,
and the page's Content Security Policy blocks every network connection (`connect-src 'none'`), so no
model or setting ever leaves the machine.

## Reporting a vulnerability

Please report security problems privately, through GitHub's **Report a vulnerability** button on this
repository's Security tab, rather than in a public issue. Useful reports include:

- a model or settings file that makes the page run script, load remote content or send data anywhere;
- a way around the Content Security Policy;
- a crafted STL, OBJ or 3MF that makes the page hang or exhaust memory.

You will get a reply as soon as possible, and a fix will be credited to you if you wish.

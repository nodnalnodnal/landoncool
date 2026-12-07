every time i change this site github keeps a commit of it. so i figured why not let people actually visit those

go to [/versions](/versions/) and click any change. the whole site loads exactly how it was right after that commit. the old desktop homepage with cowamp and the skin lab and everything still works

## the problem

github pages only serves whatever is on `main` right now. old commits are still on github but you cant just link to them

`raw.githubusercontent.com` has every file at every commit but it serves html as plain text on purpose. so you cant host a page from it

## the trick

a service worker. it sits between the page and the network and gets to answer every request itself

when you open `/v/<commit>/something` the worker grabs `something` from raw.githubusercontent.com at that commit and hands it back with the right content type. so html is html again

the annoying part is old pages use paths like `/assets/style.css`. that would load todays css not the old one. but a service worker sees every request its page makes even ones outside `/v/` so it checks which page asked and sends the file from that pages commit

it also rewrites links in the html so clicking around and iframes stay inside the same version. thats why pacman inside the halloween version still works

## the leftovers

- if you open a version link before the worker is installed github pages 404s. the 404 page installs the worker and reloads
- files from a commit never change so everything gets cached forever after the first load
- the list of versions comes from the github api which only allows 60 requests an hour per network. theres a saved copy for when that runs out

the whole worker is about 100 lines. [read it here](https://github.com/nodnalnodnal/landoncool/blob/main/sw-versions.js)

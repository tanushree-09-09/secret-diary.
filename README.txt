SECRET DIARY

A. Set up syncing first (free, about 15 minutes)
1. Go to console.firebase.google.com and create a project.
2. Build > Authentication > Get started > enable Email/Password.
3. Build > Firestore Database > Create database (production mode).
4. In Firestore > Rules, paste everything from firestore.rules and press Publish.
5. Project settings > Your apps > Web (</>). Copy the firebaseConfig object.
6. Open config.js and replace null with that object { ... }.

B. Put it online with GitHub Pages
1. On github.com choose New repository, name it secret-diary, set it to Public, and create it.
2. Click "uploading an existing file". Unzip this package, select ALL the files inside (not the folder itself), drag them in, and press Commit changes.
3. Settings > Pages > Source: Deploy from a branch > Branch: main, folder: / (root) > Save.
4. Wait a few minutes. Your link is https://YOURNAME.github.io/secret-diary/
5. In Firebase > Authentication > Settings > Authorized domains, add YOURNAME.github.io

C. Add to your phone
iPhone: open the link in Safari > Share > Add to Home Screen.
Android: open in Chrome > menu > Add to Home screen / Install app.

Without step A the diary works, but each device keeps its own separate pages.
A forgotten password cannot be recovered. Do not rename the username.

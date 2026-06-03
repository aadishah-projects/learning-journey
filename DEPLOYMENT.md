# Deployment Guide - Learning Journey Website

Your website has been successfully built! It's a fully static Next.js app exported as HTML/CSS/JS with no server required.

## Build Output

The production files are in: `/out` directory

## Deployment Options

### 1. **Vercel (Recommended - Free)**

1. Push your code to GitHub
2. Go to https://vercel.com/new
3. Import your repository
4. Vercel auto-detects Next.js projects
5. Add your domain: adityakumarshah.com.np
6. Deploy!

**Cost**: Free tier supports your use case

---

### 2. **Netlify (Free)**

1. Go to https://netlify.com
2. Connect your GitHub repository
3. Build settings:
   - Build command: `npm run build`
   - Publish directory: `out`
4. Add custom domain: adityakumarshah.com.np
5. Deploy!

---

### 3. **Self-Hosted on Your Domain**

If you already have hosting for adityakumarshah.com.np:

1. **Copy files to server**:
   ```bash
   # All files from the 'out' directory
   scp -r ./out/* user@adityakumarshah.com.np:/var/www/html/
   ```

2. **Configure your web server** (Nginx example):
   ```nginx
   server {
       listen 80;
       server_name adityakumarshah.com.np;
       
       location / {
           root /var/www/html;
           try_files $uri $uri/ /index.html;
       }
   }
   ```

3. **Enable HTTPS** (Let's Encrypt - Free):
   ```bash
   certbot certonly --webroot -w /var/www/html \
     -d adityakumarshah.com.np
   ```

---

### 4. **GitHub Pages**

1. Go to repository Settings → Pages
2. Select `Deploy from branch`
3. Choose branch with `out/` folder
4. Configure domain DNS to point to GitHub Pages

---

## Important Notes

✅ **All data stored locally in browser** - No server needed
✅ **Export/Import feature** - Users can backup their progress
✅ **Fully functional offline** - Works without internet after first load
✅ **Mobile responsive** - Works on phones, tablets, desktops

## Post-Deployment

1. Test on your domain: https://adityakumarshah.com.np
2. Add to home screen on mobile (PWA ready)
3. Share the link!

## Development Updates

To update the site:
1. Make changes locally
2. Run `npm run build`
3. Deploy the new `out/` folder to your host

---

**Recommended**: Use Vercel or Netlify for easiest setup and automatic deployments.

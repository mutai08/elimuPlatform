# Elimu Platform v2

Elimu Platform v2 is a responsive education data management and analytics web app for tracking school performance, student groups, subject results, and institutional records. The platform is designed for school administrators and education officers who need a simple way to manage data while also viewing key metrics and trends.

This project is built as a static web application with Firebase authentication and a progressive web app (PWA) setup for installable browser access.

## Features

- User authentication with Firebase Email/Password sign-in and sign-up
- Dashboard with key school performance summaries
- Institution data capture and management
- Overall performance tracking
- Boys and girls analysis pages
- Subject-wise data entry and reporting
- Analytics and reporting views
- Chat assistant widget for quick guidance
- Responsive design for desktop, tablet, and mobile devices
- Installable PWA support

## Tech Stack

- HTML5
- CSS3
- JavaScript
- Firebase Authentication
- Firebase Realtime Database
- Boxicons and custom styling
- Service worker and manifest for PWA support

## Project Structure

```text
elimuPlatform_v2/
├── index.html              # Login and registration page
├── dashboard.html          # Dashboard view
├── institutions.html       # Institution records
├── overall.html            # Overall performance form
├── boys.html               # Boys performance form
├── girls.html              # Girls performance form
├── subjects.html           # Subject analysis page
├── analytics.html          # Reports and analytics page
├── auth.js                 # Firebase configuration and auth logic
├── layout.js               # Sidebar, header, chatbot, and layout logic
├── style.css               # Main stylesheet
├── sw.js                   # Service worker for offline/PWA behavior
├── manifest.json           # Progressive web app manifest
├── schools.json            # Sample school data
├── subjects.json           # Sample subject data
├── images/                 # Assets and icons
├── README.md               # Project documentation
└── .gitignore              # Git ignore file
```

## Getting Started

### 1. Clone the project

```bash
git clone <repository-url>
cd elimuPlatform_v2
```

### 2. Set up Firebase

Create a Firebase project and enable:

- Authentication
- Email/Password sign-in
- Realtime Database

Then update the Firebase configuration in `auth.js` with your own project values:

```javascript
const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "YOUR_PROJECT_ID.firebaseapp.com",
  databaseURL: "https://YOUR_PROJECT_ID-default-rtdb.firebaseio.com",
  projectId: "YOUR_PROJECT_ID",
  storageBucket: "YOUR_PROJECT_ID.appspot.com",
  messagingSenderId: "YOUR_SENDER_ID",
  appId: "YOUR_APP_ID"
};
```

### 3. Run the app locally

Because this is a static site, you can serve it with any local web server.

Using Python:

```bash
python -m http.server 8000
```

Then open:

```text
http://localhost:8000
```

Using Node.js:

```bash
npx http-server .
```

## PWA Installation

The app includes a manifest and service worker, so it can be installed on supported browsers:

- Chrome / Edge: install option appears in the address bar
- Android: use the browser menu and choose "Add to Home screen"
- iPhone: use the Share button and select "Add to Home Screen"

## Notes

- The app is static and does not require a backend framework.
- Firebase settings must be configured before login and database operations work correctly.
- Most pages depend on shared JavaScript in `layout.js` and `auth.js` to render the navigation and auth behavior.

## License

This project is currently provided as-is for educational and administrative use. If you intend to publish or share it publicly, confirm the licensing terms for any assets or external libraries used.

## Future Improvements

- Add role-based access control
- Improve data validation for forms
- Add export to CSV/PDF
- Enhance analytics charts and filters
- Add better offline handling and caching strategies

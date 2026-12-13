// Northline admin settings. This is the only file you should need to edit.
// No service keys here: a Firebase web config is safe in the browser because
// your Firestore rules decide who can read and write.

// 1. Paste your web app config from Firebase console > Project settings > Your apps.
//    (The same values your storefront uses.)
export const firebaseConfig = {
  apiKey: "AIzaSyDc_FNqdvIi2SoBo2-Y8f-BSLh8gEvU3GQ",
  authDomain: "axora-platform-9dc15.firebaseapp.com",
  projectId: "axora-platform-9dc15",
  appId: "1:39491161521:web:088162672818046b8f0190"
};

// 2. Where your data lives in Firestore. If your collections or field names
//    differ, change them here and nothing else needs to change.
export const DATA = {
  memberships: "memberships",          // one doc per user, doc id = the user's uid
  membershipBusinessField: "businesses", // a map whose keys are business ids (as in your data), or a text field holding one id
  businesses: "businesses",            // doc id = business id
  layout: "nested",                    // "nested": businesses/{id}/products and /categories.  "flat": top-level products and categories that each carry a businessId field
  products: "products",                // collection name (inside the business doc when layout is "nested")
  categories: "categories",            // collection name, same rule as products
  categoryName: "name",
  tenantField: "businessId",          // only used when layout is "flat"
  product: {
    name: "name",
    category: "category",              // the category's name, as text
    price: "price",                    // a number
    available: "available",            // true or false
    published: "published",            // true or false
    image: "image"                     // a path like images/coat.jpg, or a data URL
  },
  business: {
    name: "name",
    whatsapp: "whatsapp",
    address: "address",
    hoursWeek: "hoursWeek",
    hoursSunday: "hoursSunday"
  },
  currency: "₦"
};

// 3. Photos are shrunk in the browser, then saved on the product itself.
//    No paid Firebase Storage plan needed.
export const IMAGE = { maxSide: 900, quality: 0.8 };

// 4. Where "View storefront" goes.
export const STOREFRONT_URL = "./";

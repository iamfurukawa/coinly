import { hashPassword } from "../src/lib/auth/password";

// Uso: npm run auth:hash -- 'minha-senha'
const password = process.argv[2];
if (!password) {
  console.error("Uso: npm run auth:hash -- '<senha>'");
  process.exit(1);
}

hashPassword(password).then((hash) => {
  console.log(hash);
  console.error(
    "\nCole em AUTH_PASSWORD_HASH (.env.local e Vercel). Use aspas simples: contém '$'.",
  );
});

# Legal setup checklist

1. Open lib/legal.js and replace every [BRACKETED] value (your name or company, town and county, support email). Update lastUpdated when you change a policy.
2. Add the footer: in app/layout.js, import LegalFooter from '@/components/LegalFooter' and put <LegalFooter /> after {children}.
3. Sign-up consent: in the register form add a required checkbox: "I agree to the Terms of Use and Privacy Policy" (link both). For students under 18 add: "A parent or guardian knows I am using Zuriora."
4. Register with the Office of the Data Protection Commissioner (odpc.go.ke) as a data controller/processor. Handling children's data makes this important. Do it before real users sign up.
5. Have a Kenyan lawyer review these pages. They are a solid draft, not legal advice.
6. Before turning on payments or real AI, update the Terms and Privacy pages (prices, refunds, M-Pesa/card provider, OpenAI).
7. Set Supabase Authentication > URL Configuration to your real site URL when you deploy.

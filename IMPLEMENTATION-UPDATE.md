# Eventora OS UI update

## Included changes

1. Replaced the previous electric-blue global theme tokens with the approved Midnight Navy + Metallic Gold palette while retaining white/cool-white surfaces and blue supporting colours.
2. Updated the admin sidebar into Overview, Operations, Finance, Business management, System and Management groups.
3. Kept the existing destinations, owner/employee visibility flags, subscription lock behaviour and platform-admin access rules. This update changes navigation labels and grouping only.
4. Improved landing-page primary and secondary button styling, added restrained gold decorative curves to the hero, and refined workflow demo transitions.
5. Improved workflow demo lifecycle: animations pause when the tab is hidden, only animate while in view, and retain reduced-motion support and manual step controls.
6. Updated the public header to expose phone contact, Book a demo, Sign in and Request access in a layout closer to the approved reference.

## Asset handling

Existing image files and image references were preserved. No stock, AI-generated or replacement images were introduced. The hero dashboard and workflow previews remain the existing coded product mockups.

## Not changed

- Supabase/database schema or data
- Authentication and permission rules
- Booking, quotation, billing or payment business logic
- Financial calculations
- Payment gateway integration
- Existing routes and exports

## Validation

A TypeScript/build validation could not be completed in this environment because `npm ci` did not finish installing the locked dependencies before the execution time limit. Run `npm ci`, `npm run typecheck` and `npm run build` locally before deployment.

## Review before deployment

Check the sidebar on owner and employee accounts, collapsed/mobile navigation, all existing route destinations, and the landing page at desktop and mobile widths. This is a frontend presentation/navigation update, not a production security or payment-system audit.

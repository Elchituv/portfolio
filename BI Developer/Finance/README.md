# Finance

Finance projects in BI Developer, covering borrowing costs, pricing and promotions. Each link opens the project in Data Analyst.

## [Loan Amortization Calculator](../../Data%20Analyst/Loan-Amortization-Calculator/)

**Business question:** How much total interest does six months of partial grace add, and what does it do to monthly cash flow?

**Data:** Inputs: principal, annual fixed rate, term and grace. Each scheduled payment is stored as a separate row.

**Solution process:** Compare no grace with partial grace using the same principal, rate and term. Sum interest across all payments.

**Results & limitations:** In the ₪100,000 example at 5% for 48 months, six months of partial grace add about ₪1,172 in interest. No-grace monthly payment: ₪2,302.93. The model does not accrue interest during full grace.

## [Grocery Basket Analysis](../../Data%20Analyst/Grocery-Basket-Analysis/)

**Business question:** Which bundles merit a discount test, and how can the team avoid giving away margin on items already bought together?

**Data:** Completed orders, line items, product and customer records from the marketplace challenge, with order value and promo discounts.

**Solution process:** Rank groups by product affinity. Compare promo use, discount rates and basket value. The proposed next step uses a control group to test incremental sales. Cost data would be needed to estimate margin.

**Results & limitations:** The work proposes bundle tests; it does not demonstrate incremental profit. The v1 review found duplicate item rows that should be removed before relying on pair counts.

[Back to BI Developer](../README.md)

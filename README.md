# Elchanan Achituv — Data Portfolio

**Process Engineer → Data Analyst · BI Developer · AI Builder** | 4+ years of biomedical data analysis

[![LinkedIn](https://img.shields.io/badge/LinkedIn-Elchanan%20Achituv-0A66C2?logo=linkedin&logoColor=white)](https://www.linkedin.com/in/elchanan-achituv-data-driven/)
[![GitHub](https://img.shields.io/badge/GitHub-Elchituv-181717?logo=github&logoColor=white)](https://github.com/Elchituv)
![Location](https://img.shields.io/badge/Location-Israel-555555)

---

## About me

I'm a process engineer who moved into data through the lab. For over four years at **MD Biosciences Neuro**, a preclinical CRO, I analysed biological data and helped design in-vitro and in-vivo experiments — statistics in Prism and Python, image processing in ImageJ and Deep Pathology, and automated brain-lesion mapping that replaced manual annotation. I co-authored a peer-reviewed electrophysiology study published in *The Journal of Pain* (2024).

Before that I worked in **GMP quality and product release** at Omrix Biopharmaceuticals and in **R&D** at Daika, with additional training in control and automation (PLC, Arduino). In 2025 I completed the **Biomedical Data Analyst** program (Association of Engineers and Architects in Israel, the Hebrew University and the Israel Innovation Authority).

That mix shapes how I work: I validate data before I trust it, I check that comparisons are fair before I make them, and I translate results into decisions — money, risk, or the next experiment.

### Roles I'm looking for

I'm open to work in three directions — one folder of this portfolio for each — especially in healthtech and pharma:

| Role | What I bring |
|---|---|
| **[Data Analyst](Data%20Analyst/)** | SQL and Python analysis, statistical testing, data-quality audits, clear write-ups for decision makers |
| **[BI Developer](BI%20Developer/)** | Power BI dashboards, data modelling and financial analysis (sales and margin, cost of credit, promotions) that let business users answer their own questions |
| **[AI Builder](AI%20Builder/)** | AI-powered automations (n8n, Make, Zapier) and LLM workflows that take repetitive work off people's plates |

Let's connect on [LinkedIn](https://www.linkedin.com/in/elchanan-achituv-data-driven/).

---

## Portfolio structure

```
portfolio/
├── AI Builder/       → AI automations, LLM pipelines, agents
├── BI Developer/     → dashboards and BI projects
│   └── Finance/      → borrowing costs and promotions
└── Data Analyst/     → experiments, audits and finance projects
```

## Project gallery

Open a cover to see the project and its infographic.

<table>
  <tr>
    <td valign="top"><a href="AI%20Builder/n8n-lead-triage/"><img alt="AI Lead Triage cover" src="assets/portfolio/lead-cover.png" width="240"></a><br><strong><a href="AI%20Builder/n8n-lead-triage/">AI Lead Triage</a></strong><br>When should a person review a lead?</td>
    <td valign="top"><a href="Data%20Analyst/Coffee-Cart-AB-Test/"><img alt="Coffee Cart Conversion cover" src="assets/portfolio/coffee-cover.png" width="240"></a><br><strong><a href="Data%20Analyst/Coffee-Cart-AB-Test/">Coffee Cart Conversion</a></strong><br>Did a friendlier sign sell more coffee?</td>
    <td valign="top"><a href="Data%20Analyst/Colony-Arrival-Logs-Audit/"><img alt="Colony Arrival Logs Audit cover" src="assets/portfolio/colony-cover.png" width="240"></a><br><strong><a href="Data%20Analyst/Colony-Arrival-Logs-Audit/">Colony Arrival Logs Audit</a></strong><br>Who arrived before the colony opened?</td>
  </tr>
  <tr>
    <td valign="top"><a href="Data%20Analyst/VetNet-Data-Quality-Audit/"><img alt="VetNet Data Quality Audit cover" src="assets/portfolio/vet-cover.png" width="240"></a><br><strong><a href="Data%20Analyst/VetNet-Data-Quality-Audit/">VetNet Data Quality Audit</a></strong><br>Can four clinics trust one database?</td>
    <td valign="top"><a href="BI%20Developer/PharmaDist-Sales-Delivery/"><img alt="PharmaDist Sales &amp; Delivery cover" src="assets/portfolio/pharma-cover.png" width="240"></a><br><strong><a href="BI%20Developer/PharmaDist-Sales-Delivery/">PharmaDist Sales &amp; Delivery</a></strong><br>Sales grew. Did service keep up?</td>
    <td valign="top"><a href="Data%20Analyst/Grocery-Basket-Analysis/"><img alt="Grocery Basket Analysis cover" src="assets/portfolio/grocery-cover.png" width="240"></a><br><strong><a href="Data%20Analyst/Grocery-Basket-Analysis/">Grocery Basket Analysis</a></strong><br>What belongs in a bundle?</td>
  </tr>
  <tr>
    <td valign="top"><a href="Data%20Analyst/Loan-Amortization-Calculator/"><img alt="Loan Amortization Calculator cover" src="assets/portfolio/loan-cover.png" width="240"></a><br><strong><a href="Data%20Analyst/Loan-Amortization-Calculator/">Loan Amortization Calculator</a></strong><br>What does six months of grace cost?</td>
  </tr>
</table>

[Explore Finance](BI%20Developer/Finance/)

## Featured projects

| Project | Question | Stack | Result |
|---|---|---|---|
| [Coffee Cart Conversion](Data%20Analyst/Coffee-Cart-AB-Test/) | Did a cheerful sign sell more coffee? | Python · statsmodels | +10.5 pp conversion, p < 0.001, ≈ $42 extra revenue/day |
| [Grocery Basket Analysis](Data%20Analyst/Grocery-Basket-Analysis/) | Which products should be bundled, and for whom? | Python · pandas | Lift-based bundles, RFM segments, promo evaluation |
| [Loan Amortization Calculator](Data%20Analyst/Loan-Amortization-Calculator/) | What does a loan — and its grace period — really cost? | Python · SQLite | Full Spitzer schedules stored and summarised in SQL |
| [PharmaDist — Sales & Delivery Performance](BI%20Developer/PharmaDist-Sales-Delivery/) | Sales are growing, but is service keeping up? | Power BI · DAX · SQL | OTIF 73% vs an 80% target; two separate problems found: incomplete orders and late deliveries |
| [VetNet Data Quality Audit](Data%20Analyst/VetNet-Data-Quality-Audit/) | Can a merged four-clinic database be trusted? | PostgreSQL | Generic column profiling + audit framework |
| [Colony Arrival Logs Audit](Data%20Analyst/Colony-Arrival-Logs-Audit/) | Are there impossible records in a registry? | PostgreSQL | 19 / 503 anomalies found, schema constraint added |

## How every project is documented

Each project folder has a README with the same structure, so it can be skimmed in two minutes:

1. **The business question** — what decision the analysis supports
2. **Data** — sources, grain and quirks
3. **Solution process** — the steps, and why each one was needed
4. **Results** — numbers and the recommendation
5. **Feedback & iteration** — what review caught and what I changed

New projects start from [`PROJECT_TEMPLATE.md`](PROJECT_TEMPLATE.md).

## Toolbox

- **Data:** Python (pandas, NumPy, SciPy, statsmodels, matplotlib, seaborn) · SQL (PostgreSQL, SQLite, DBeaver) · Excel · GraphPad Prism · MATLAB
- **BI:** Power BI
- **AI & automation:** n8n · Make · Zapier · LLM APIs
- **Domain:** preclinical research (GLP), GMP and quality, image analysis (ImageJ, Deep Pathology)

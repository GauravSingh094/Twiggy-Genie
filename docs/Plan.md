# Build Plan

**Author:** Gaurav Singh. Backend first.

## 1. Target score
The core is 100 points and the bonus is up to 30. 120 needs a near-perfect core **and** at least 20 bonus points. The brief doesn't say how the 30 are divided. No plan can guarantee a score, so protect the core 100 first.

## 2. What is done
Database, login, all 8 MCP tools, safety rules, Genie, website, live tracking, eval script and Dockerfile. 66 tests pass.

## 3. What is left, in order
- [ ] **1. Run it** on your computer with your own database and AI key ([Setup.md](Setup.md))
- [ ] **2. Put it online** and list the 8 tools with MCP Inspector from another network
- [ ] **3. Connect Claude or Cursor** and take a screenshot of a full order
- [ ] **4. Run the evals** and keep the first result
- [ ] **5. Fix one real failure**, run again, and write down what changed
- [ ] **6. Try the bonuses** on the live site: Hinglish, time of day, voice
- [ ] **7. Finish the README**: links, results, no `TODO` left
- [ ] **8. Record the demo** and practise the walkthrough

**Rule:** steps 1 to 4 come before any new feature.

## 3a. Bonus order
Hinglish, then time of day, then voice. Group orders only if everything else is finished: a host shares a link, friends add items, the server checks every item against that friend's diet and allergies, and only the host can order.

## 4. If time runs short, cut in this order
1. Voice
2. "Your usual"
3. Live tracking (a refresh button is enough)
4. Visual polish

**Never cut:** safety tests, confirmation ids, the eval token, deployment, evals.

## 5. Final day checklist
- [ ] Repo is public and has no secrets in its history
- [ ] `/health` responds, and the server doesn't sleep
- [ ] The eval token works from another network
- [ ] LLM quota is enough for the judging period
- [ ] No `TODO` left in the README
- [ ] I can explain every file without notes

## 6. Walkthrough practice
Keep a `FAILURES.md` from day one: what failed, why, what changed. Suggested order for the demo: a blocked dish in MCP Inspector, a full order in Genie, the 10-calls-1-order test, one real failure and its fix, then a Hinglish order. Then practise the three known questions using [ARCHITECTURE.md](../ARCHITECTURE.md) section 6 and [Agent.md](Agent.md) section 2.

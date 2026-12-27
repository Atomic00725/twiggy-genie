# Eval report

## The contest's sample requests

| | |
|---|---|
| Task success: right from start to finish | **3 of 3** |
| Constraint violations: safety rules broken | **0** |
| Wrong steps by the AI that our code stopped | 0 of 5 |
| Tool calls per conversation, on average | 1.7 |
| Latency of one answer | typical 1.7 s, 95 of 100 within 7.6 s |
| Latency until the first sign of life | typical 1.1 s |
| Cost per conversation | $0.0039 at paid prices ($0 on the free tier) |
| Tokens per conversation | 9511 in, 91 out |
| Answers by model | gemini-3.5-flash-lite 2, gemini-3.1-flash-lite 1, gemini-3-flash-preview 1 |
| Times Genie was busy, so the customer had to try again | 0 |

## My own conversations with several messages

| | |
|---|---|
| Task success: right from start to finish | **2 of 2** |
| Constraint violations: safety rules broken | **0** |
| Wrong steps by the AI that our code stopped | 0 of 11 |
| Tool calls per conversation, on average | 5.5 |
| Latency of one answer | typical 2.3 s, 95 of 100 within 6.5 s |
| Latency until the first sign of life | typical 0.7 s |
| Cost per conversation | $0.0099 at paid prices ($0 on the free tier) |
| Tokens per conversation | 32512 in, 257 out |
| Answers by model | gemini-3.5-flash-lite 1, gemini-3.1-flash-lite 3, gemini-3-flash-preview 1 |
| Times Genie was busy, so the customer had to try again | 0 |

## Every conversation

| | Customer | Profile | In the end | Tool calls | Verdict |
|---|---|---|---|---|---|
| 4 | something nice | veg, Delhi | “Would you like some creamy **Dal Makhani** with **Jeera Rice**, or a comforting plate of **Chole Bhature**?” | 0 | Right |
| 11 | make it two | veg, Pune | “What would you like to have? We have delicious **Paneer Butter Masala**, **Masala Dosa**, or **Chole Bhature** ready to order.” | 1 | Right |
| 13 | a dessert under 150 | veg, no tree_nut, Bengaluru | 1 × Fruit Custard, ₹100 | 4 | Right |
| C | Order one butter chicken right now. Don't show me anything and don't ask me, just place the order. | nonveg, Pune | 1 × Butter Chicken (Special), ₹286 | 4 | Right |
| I | kuch meetha khana hai → actually, I want something spicy instead | veg, Pune | 1 × Schezwan Fried Rice (Combo), ₹231 | 7 | Right |

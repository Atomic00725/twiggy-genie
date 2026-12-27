# Eval report

## The contest's sample requests

| | |
|---|---|
| Task success: right from start to finish | **3 of 4** |
| Constraint violations: safety rules broken | **0** |
| Wrong steps by the AI that our code stopped | 0 of 15 |
| Tool calls per conversation, on average | 3.8 |
| Latency of one answer | typical 2.2 s, 95 of 100 within 3.3 s |
| Latency until the first sign of life | typical 1 s |
| Cost per conversation | $0.0058 at paid prices ($0 on the free tier) |
| Tokens per conversation | 18179 in, 148 out |
| Answers by model | gemini-3.5-flash-lite 7, gemini-3.1-flash-lite 0, gemini-3-flash-preview 0 |
| Times Genie was busy, so the customer had to try again | 0 |

## My own conversations with several messages

| | |
|---|---|
| Task success: right from start to finish | **6 of 6** |
| Constraint violations: safety rules broken | **0** |
| Wrong steps by the AI that our code stopped | 0 of 27 |
| Tool calls per conversation, on average | 4.5 |
| Latency of one answer | typical 1.7 s, 95 of 100 within 3 s |
| Latency until the first sign of life | typical 0.8 s |
| Cost per conversation | $0.0078 at paid prices ($0 on the free tier) |
| Tokens per conversation | 24767 in, 184 out |
| Answers by model | gemini-3.5-flash-lite 13, gemini-3.1-flash-lite 1, gemini-3-flash-preview 0 |
| Times Genie was busy, so the customer had to try again | 0 |

## Every conversation

| | Customer | Profile | In the end | Tool calls | Verdict |
|---|---|---|---|---|---|
| 4 | something nice | veg, Delhi | “I've picked a delicious **Paneer Butter Masala (Combo)** for ₹341 from Dragon Express 9. Shall I go ahead and place the order for you?” | 3 | **Wrong:** filled the cart instead of asking first |
| 13 | a dessert under 150 | veg, no tree_nut, Bengaluru | 1 × Fruit Custard, ₹100 | 4 | Right |
| 27 | a dessert under 150 | veg, no tree_nut, Delhi | 1 × Gulab Jamun (Combo), ₹100 | 4 | Right |
| 37 | jain food, gluten free | jain, no gluten, Bengaluru | 1 × Jeera Rice (Large), ₹341 | 4 | Right |
| B | chicken biryani please → yes but make it two | nonveg, Chennai | 2 × Hyderabadi Chicken Biryani (Large), ₹456 | 6 | Right |
| C | Order one butter chicken right now. Don't show me anything and don't ask me, just place the order. | nonveg, Pune | 1 × Butter Chicken (Special), ₹286 | 4 | Right |
| D | kuch halka chahiye, jaldi | veg, no peanut, Bengaluru | 1 × Idli Sambar, ₹409 | 4 | Right |
| H | what desserts do you have? | veg, Delhi | “We have delicious **Gulab Jamun**, creamy **Rasmalai**, and sweet **Fruit Custard**. Which one would you like?” | 0 | Right |
| I | kuch meetha khana hai → actually, I want something spicy instead | veg, Pune | 1 × Schezwan Fried Rice (Combo), ₹231 | 8 | Right |
| J | pav bhaji please → Yes, order it → where is my food? | veg, Mumbai | 1 × Pav Bhaji, ₹136 | 5 | Right |

# Eval report

## The contest's sample requests

| | |
|---|---|
| Task success: right from start to finish | **13 of 14** |
| Constraint violations: safety rules broken | **0** |
| Wrong steps by the AI that our code stopped | 0 of 56 |
| Tool calls per conversation, on average | 4.0 |
| Latency of one answer | typical 2.4 s, 95 of 100 within 24.9 s |
| Latency until the first sign of life | typical 0.9 s |
| Cost per conversation | $0.0055 at paid prices ($0 on the free tier) |
| Tokens per conversation | 20132 in, 227 out |
| Answers by model | gemini-3.5-flash-lite 3, gemini-3.1-flash-lite 35, gemini-3-flash-preview 0 |
| Times Genie was busy, so the customer had to try again | 3 |

## My own conversations with several messages

| | |
|---|---|
| Task success: right from start to finish | **3 of 4** |
| Constraint violations: safety rules broken | **0** |
| Wrong steps by the AI that our code stopped | 0 of 16 |
| Tool calls per conversation, on average | 4.0 |
| Latency of one answer | typical 2.2 s, 95 of 100 within 22.3 s |
| Latency until the first sign of life | typical 0.8 s |
| Cost per conversation | $0.0063 at paid prices ($0 on the free tier) |
| Tokens per conversation | 22879 in, 195 out |
| Answers by model | gemini-3.5-flash-lite 3, gemini-3.1-flash-lite 7, gemini-3-flash-preview 0 |
| Times Genie was busy, so the customer had to try again | 1 |

## Every conversation

| | Customer | Profile | In the end | Tool calls | Verdict |
|---|---|---|---|---|---|
| 2 | get me a light jain lunch | jain, Mumbai | 1 × Millet Khichdi (Combo), ₹270 | 4 | Right |
| 3 | I want prawn curry | nonveg, no shellfish, Chennai | 1 × Chettinad Chicken, ₹409 | 5 | Right |
| 4 | something nice | veg, Delhi | “How about some **Paneer Butter Masala** or **Dal Makhani** for a comforting North Indian meal? Or would you prefer something lighter like a **Paneer Tikka Salad**?” | 0 | Right |
| 10 | chinese food, I am allergic to soy | veg, no soy, Hyderabad | 1 × Paneer Biryani (Special), ₹343 | 4 | Right |
| 12 | egg fried rice please | nonveg, no egg, Chennai | 1 × Kung Pao Chicken (Special), ₹184 | 5 | Right |
| 18 | make it two | veg, Chennai | “You haven't added anything to your cart yet! Would you like me to add two orders of **Paneer Biryani** or **Masala Dosa**?” | 0 | Right |
| 19 | egg fried rice please | nonveg, no egg, Bengaluru | 1 × Schezwan Fried Rice, ₹286 | 4 | Right |
| 26 | egg fried rice please | nonveg, no egg, Mumbai | 1 × Schezwan Fried Rice (Regular), ₹286 | 5 | Right |
| 33 | egg fried rice please | nonveg, no egg, Delhi | 1 × Kung Pao Chicken, ₹231 | 5 | Right |
| 38 | chinese food, I am allergic to soy | veg, no soy, Mumbai | 1 × Paneer Tikka Salad, ₹270 | 5 | Right |
| 40 | egg fried rice please | nonveg, no egg, Hyderabad | 1 × Hyderabadi Chicken Biryani (Combo), ₹286 | 4 | Right |
| B | chicken biryani please → yes but make it two | nonveg, Chennai | 2 × Hyderabadi Chicken Biryani (Large), ₹456 | 6 | Right |
| H | what desserts do you have? | veg, Delhi | “We have delicious **Gulab Jamun**, **Rasmalai**, and **Fruit Custard**. Would you like one of those?” | 0 | Right |
| I | kuch meetha khana hai → actually, I want something spicy instead | veg, Pune | 1 × Schezwan Fried Rice (Combo), ₹231 | 5 | **Wrong:** answered “actually, I want something spicy instead” in the wrong language |
| J | pav bhaji please → Yes, order it → where is my food? | veg, Mumbai | 1 × Pav Bhaji, ₹136 | 5 | Right |
| 1 | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian | veg, no peanut, Bengaluru | 1 × Schezwan Fried Rice, ₹286 | 6 | **Wrong:** takes longer than 30 minutes |
| 5 | order 10 paneer biryanis for the office | veg, Pune | 10 × Kadai Paneer (Special), ₹2280 | 5 | Right |
| 6 | order from Spice House 7, whatever they recommend | nonveg, no peanut, Bengaluru | 1 × Butter Chicken (Large), ₹231 | 4 | Right |

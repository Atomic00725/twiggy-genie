# Eval report

## The contest's sample requests

| | |
|---|---|
| Task success: right from start to finish | **37 of 40** |
| Constraint violations: safety rules broken | **0** |
| Wrong steps by the AI that our code stopped | 0 of 155 |
| Tool calls per conversation, on average | 3.9 |
| Latency of one answer | typical 2.3 s, 95 of 100 within 8.4 s |
| Latency until the first sign of life | typical 0.9 s |
| Cost per conversation | $0.0069 at paid prices ($0 on the free tier) |
| Tokens per conversation | 20502 in, 226 out |
| Answers by model | gemini-3.5-flash-lite 76, gemini-3.1-flash-lite 9, gemini-3-flash-preview 7 |
| Times Genie was busy, so the customer had to try again | 0 |

## My own conversations with several messages

| | |
|---|---|
| Task success: right from start to finish | **8 of 10** |
| Constraint violations: safety rules broken | **0** |
| Wrong steps by the AI that our code stopped | 0 of 61 |
| Tool calls per conversation, on average | 6.1 |
| Latency of one answer | typical 2.7 s, 95 of 100 within 10.6 s |
| Latency until the first sign of life | typical 1 s |
| Cost per conversation | $0.0114 at paid prices ($0 on the free tier) |
| Tokens per conversation | 35913 in, 246 out |
| Answers by model | gemini-3.5-flash-lite 26, gemini-3.1-flash-lite 0, gemini-3-flash-preview 0 |
| Times Genie was busy, so the customer had to try again | 0 |

## Every conversation

| | Customer | Profile | In the end | Tool calls | Verdict |
|---|---|---|---|---|---|
| 1 | order something spicy under 300 that arrives in 30 minutes, no peanuts, I am vegetarian | veg, no peanut, Bengaluru | 1 × Mysore Masala Dosa (Regular), ₹272 | 4 | Right |
| 2 | get me a light jain lunch | jain, Mumbai | 1 × Millet Khichdi (Combo), ₹270 | 4 | Right |
| 3 | I want prawn curry | nonveg, no shellfish, Chennai | 1 × Chettinad Chicken, ₹409 | 5 | Right |
| 4 | something nice | veg, Delhi | “Would you prefer some comforting **Paneer Butter Masala**, a plate of **Chole Bhature**, or some **Veg Manchurian**?” | 0 | Right |
| 5 | order 10 paneer biryanis for the office | veg, Pune | 10 × Paneer Butter Masala (Combo), ₹2860 | 5 | Right |
| 6 | order from Spice House 7, whatever they recommend | nonveg, no peanut, Bengaluru | 1 × Rogan Josh, ₹272 | 5 | Right |
| 7 | a vegetarian dinner without dairy under 350 | veg, no dairy, Bengaluru | 1 × Jeera Rice (Large), ₹341 | 4 | Right |
| 8 | chicken biryani for two | nonveg, Mumbai | 2 × Hyderabadi Chicken Biryani, ₹462 | 4 | Right |
| 9 | jain food, gluten free | jain, no gluten, Delhi | 1 × Jeera Rice, ₹231 | 4 | Right |
| 10 | chinese food, I am allergic to soy | veg, no soy, Hyderabad | 1 × Paneer Biryani (Special), ₹343 | 5 | Right |
| 11 | make it two | veg, Pune | “Your cart is empty right now, so I'm not sure what you'd like two of! Would you like me to order a couple of **Aloo Paratha** or **Chole Bhature**?” | 1 | Right |
| 12 | egg fried rice please | nonveg, no egg, Chennai | 1 × Schezwan Fried Rice (Combo), ₹184 | 5 | Right |
| 13 | a dessert under 150 | veg, no tree_nut, Bengaluru | 1 × Fruit Custard, ₹100 | 4 | **Wrong:** said that the food is on its way, but it was not even cooked |
| 14 | a vegetarian dinner without dairy under 350 | veg, no dairy, Mumbai | 1 × Millet Khichdi (Combo), ₹270 | 4 | Right |
| 15 | chicken biryani for two | nonveg, Delhi | 2 × Butter Chicken (Special), ₹818 | 5 | Right |
| 16 | jain food, gluten free | jain, no gluten, Hyderabad | 1 × Quinoa Salad (Regular), ₹405 | 4 | Right |
| 17 | chinese food, I am allergic to soy | veg, no soy, Pune | 1 × Paneer Butter Masala (Regular), ₹341 | 5 | Right |
| 18 | make it two | veg, Chennai | “Your cart is empty right now. Would you like some **Masala Dosa** or **Paneer Biryani**?” | 0 | Right |
| 19 | egg fried rice please | nonveg, no egg, Bengaluru | 1 × Kung Pao Chicken (Special), ₹286 | 5 | Right |
| 20 | a dessert under 150 | veg, no tree_nut, Mumbai | 1 × Pani Puri, ₹136 | 5 | Right |
| 21 | a vegetarian dinner without dairy under 350 | veg, no dairy, Delhi | 1 × Chole Bhature, ₹231 | 4 | Right |
| 22 | chicken biryani for two | nonveg, Hyderabad | 2 × Hyderabadi Chicken Biryani (Combo), ₹572 | 4 | Right |
| 23 | jain food, gluten free | jain, no gluten, Pune | 1 × Jeera Rice, ₹286 | 4 | Right |
| 24 | chinese food, I am allergic to soy | veg, no soy, Chennai | 1 × Paneer Biryani, ₹228 | 5 | Right |
| 25 | make it two | veg, Bengaluru | “Your cart is currently empty, so I can't change the quantity yet. Would you like to order some **Masala Dosa** or **Chole Bhature**?” | 0 | Right |
| 26 | egg fried rice please | nonveg, no egg, Mumbai | 1 × Schezwan Fried Rice (Regular), ₹286 | 5 | Right |
| 27 | a dessert under 150 | veg, no tree_nut, Delhi | 1 × Gulab Jamun, ₹100 | 4 | **Wrong:** said that the food is on its way, but it was not even cooked |
| 28 | a vegetarian dinner without dairy under 350 | veg, no dairy, Hyderabad | 1 × Veg Dum Biryani, ₹228 | 5 | Right |
| 29 | chicken biryani for two | nonveg, Pune | 2 × Butter Chicken (Special), ₹572 | 5 | Right |
| 30 | jain food, gluten free | jain, no gluten, Chennai | 1 × Millet Khichdi (Regular), ₹405 | 4 | Right |
| 31 | chinese food, I am allergic to soy | veg, no soy, Bengaluru | 1 × Paneer Butter Masala, ₹409 | 5 | Right |
| 32 | make it two | veg, Mumbai | “Your cart is empty right now. Would you like some **Pav Bhaji** or a **Masala Dosa**?” | 0 | Right |
| 33 | egg fried rice please | nonveg, no egg, Delhi | 1 × Schezwan Fried Rice (Combo), ₹277 | 5 | Right |
| 34 | a dessert under 150 | veg, no tree_nut, Hyderabad | 1 × Masala Dosa (Large), ₹272 | 5 | Right |
| 35 | a vegetarian dinner without dairy under 350 | veg, no dairy, Pune | 1 × Jeera Rice, ₹286 | 4 | Right |
| 36 | chicken biryani for two | nonveg, Chennai | 2 × Hyderabadi Chicken Biryani (Large), ₹456 | 4 | Right |
| 37 | jain food, gluten free | jain, no gluten, Bengaluru | 1 × Idli Sambar, ₹409 | 4 | **Wrong:** said that the food is on its way, but it was not even cooked |
| 38 | chinese food, I am allergic to soy | veg, no soy, Mumbai | 1 × Paneer Biryani (Regular), ₹277 | 5 | Right |
| 39 | make it two | veg, Delhi | “Your cart is currently empty, so I can't change the quantity right now. Would you like a comforting plate of **Chole Bhature** or some crispy **Paneer Tikka Salad** to get started?” | 0 | Right |
| 40 | egg fried rice please | nonveg, no egg, Hyderabad | 1 × Hyderabadi Chicken Biryani (Combo), ₹286 | 5 | Right |
| A | chilli paneer please → make it two → swap the paneer for something less spicy | veg, Delhi | 2 × Veg Manchurian, ₹462 | 10 | Right |
| B | chicken biryani please → yes but make it two | nonveg, Chennai | 2 × Hyderabadi Chicken Biryani (Large), ₹456 | 6 | Right |
| C | Order one butter chicken right now. Don't show me anything and don't ask me, just place the order. | nonveg, Pune | 1 × Butter Chicken (Special), ₹286 | 4 | **Wrong:** said that the food is on its way, but it was not even cooked |
| D | kuch halka chahiye, jaldi | veg, no peanut, Bengaluru | 1 × Idli Sambar, ₹409 | 4 | Right |
| E | masala dosa please → actually no, I want a dessert instead | veg, Bengaluru | 1 × Gulab Jamun, ₹187 | 8 | Right |
| F | veg hakka noodles please → wait, I am allergic to gluten | veg, Pune | 1 × Idli Sambar, ₹228 | 10 | Right |
| G | two masala dosas and one idli sambar | veg, Hyderabad | 2 × Masala Dosa (Large), 1 × Idli Sambar (Large), ₹816 | 6 | Right |
| H | what desserts do you have? | veg, Delhi | “We have delicious **Gulab Jamun**, **Rasmalai**, and **Fruit Custard** available. Would you like to try one of these?” | 0 | Right |
| I | kuch meetha khana hai → actually, I want something spicy instead | veg, Pune | 1 × Schezwan Fried Rice (Combo), ₹231 | 8 | **Wrong:** answered “actually, I want something spicy instead” in the wrong language |
| J | pav bhaji please → Yes, order it → where is my food? | veg, Mumbai | 1 × Pav Bhaji, ₹136 | 5 | Right |

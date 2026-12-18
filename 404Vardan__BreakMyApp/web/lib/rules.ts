// Plain-English meaning of each rule (the rules themselves live in agent/rules).
export const RULES: Record<string, string> = {
  SERVER_ERROR: "The page crashed on the server instead of loading (an error 500).",
  API_SERVER_ERROR: "The server crashed when sent something it should have politely refused.",
  JS_ERROR: "The page hit an error in its own code while you were using it.",
  DEAD_LINK: "A link takes you to a page that doesn't exist.",
  BROKEN_ASSET: "A picture or file the page needs is missing.",
  BROKEN_VALUE: "The page shows a broken value like NaN, undefined or null to the customer.",
  PROMISE_BROKEN: "The site promised customers something (like free delivery above a price) and the shop didn't keep it.",
  LEAKED_ERROR_DETAILS: "An error showed users the app's insides: a stack trace, a code file and line, or a database error.",
  HTML_INJECTION: "Text a user typed was turned into live page content, which attackers can abuse.",
  NEG_MONEY: "An amount of money on the page went below zero.",
  DISCOUNT_EXCEEDS_SUBTOTAL: "The discount is bigger than the order itself.",
  TOTAL_MISMATCH: "The cart charges a different price from the one in the shop.",
  DUPLICATE_RECORD: "One click created more than one order or account.",
  EMPTY_FORM_ACCEPTED: "A form was accepted with every field left empty.",
};

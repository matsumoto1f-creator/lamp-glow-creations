// Where every box sits on the one-page application (letter size, 612 x 792 points). Kept apart
// from application-pdf.ts so the page that shows the form does not have to load the PDF builder
// (pdf-lib and its fonts, over a megabyte) just to know where the boxes are. No imports.
//
// The page is Stevie's own design (Lamp Admin, 2026-12-14): "Lamp Working Capital
// Application.pdf". Every box below is that file's own form field, moved over unchanged
// (its field names noted where ours differ); only the two signature lines are measured from
// the page, because his file has no field there.

/** A box on the form in top-left page points: left, top, right, bottom. */
export type Box = readonly [number, number, number, number];

/** Text boxes, from the fields of Stevie's template (letter size, 612 x 792). */
export const TEXT_FIELDS: Record<string, Box> = {
  legal_name: [27.75, 90, 299.62, 104.25],
  dba: [312.38, 90, 584.25, 104.25],
  business_address: [27.75, 116.25, 299.62, 130.5],
  business_city: [312.38, 116.25, 441.94, 130.5],
  business_state: [453.19, 116.25, 493.12, 130.5],
  business_zip: [502.12, 116.25, 584.25, 130.5],
  business_phone: [27.75, 142.5, 157.31, 156.75],
  business_email: [170.06, 142.5, 347.06, 156.75],
  business_start_date: [359.81, 142.5, 441.94, 156.75],
  ein: [454.69, 142.5, 584.25, 156.75],
  entity_type: [27.75, 168.75, 157.31, 183],
  industry: [170.06, 168.75, 299.62, 183],
  business_bank: [312.38, 168.75, 441.94, 183],
  monthly_deposit_count: [454.69, 168.75, 584.25, 183],
  monthly_revenue: [27.75, 195, 157.31, 209.25],
  monthly_card_volume: [170.06, 195, 299.62, 209.25],
  monthly_rent: [454.69, 195, 584.25, 209.25],

  owner1_first_name: [27.75, 267.75, 157.31, 282],
  owner1_last_name: [170.06, 267.75, 299.62, 282],
  owner1_title: [312.38, 267.75, 394.5, 282],
  owner1_ownership: [407.25, 267.75, 489.38, 282],
  owner1_credit: [502.12, 267.75, 584.25, 282],
  owner1_address: [27.75, 294, 299.62, 308.25],
  owner1_city: [312.38, 294, 441.94, 308.25],
  owner1_state: [453.19, 294, 493.12, 308.25],
  owner1_zip: [502.12, 294, 584.25, 308.25],
  owner1_mobile: [27.75, 320.25, 157.31, 334.5],
  owner1_email: [170.06, 320.25, 347.06, 334.5],
  owner1_ssn: [359.81, 320.25, 489.38, 334.5],
  owner1_dob: [502.12, 320.25, 584.25, 334.5],

  owner2_first_name: [27.75, 366.75, 157.31, 381],
  owner2_last_name: [170.06, 366.75, 299.62, 381],
  owner2_title: [312.38, 366.75, 394.5, 381],
  owner2_ownership: [407.25, 366.75, 489.38, 381],
  owner2_credit: [502.12, 366.75, 584.25, 381],
  owner2_address: [27.75, 393, 299.62, 407.25],
  owner2_city: [312.38, 393, 441.94, 407.25],
  owner2_state: [453.19, 393, 493.12, 407.25],
  owner2_zip: [502.12, 393, 584.25, 407.25],
  owner2_mobile: [27.75, 419.25, 157.31, 433.5],
  owner2_email: [170.06, 419.25, 347.06, 433.5],
  owner2_ssn: [359.81, 419.25, 489.38, 433.5],
  owner2_dob: [502.12, 419.25, 584.25, 433.5],

  amount_requested: [27.75, 465.75, 204.75, 480],
  lamp_rep: [454.69, 465.75, 584.25, 480],

  balance1_funder: [27.75, 497.25, 204.75, 511.5],
  balance1_original: [217.5, 497.25, 299.62, 511.5],
  balance1_current: [312.38, 497.25, 394.5, 511.5],
  balance1_payment: [407.25, 497.25, 489.38, 511.5],
  balance1_payoff: [502.12, 497.25, 584.25, 511.5],

  balance2_funder: [27.75, 516, 204.75, 530.25],
  balance2_original: [217.5, 516, 299.62, 530.25],
  balance2_current: [312.38, 516, 394.5, 530.25],
  balance2_payment: [407.25, 516, 489.38, 530.25],
  balance2_payoff: [502.12, 516, 584.25, 530.25],

  owner1_print_name: [27.75, 695.05, 204.75, 709.3],
  // On the signature line, from the "x" to the end of the rule (the template draws no field there).
  owner1_signature: [228, 694.5, 441.7, 708.5],
  owner1_sign_date: [454.69, 695.05, 584.25, 709.3],
  owner2_print_name: [27.75, 724.3, 204.75, 738.55],
  owner2_signature: [228, 723.8, 441.7, 737.8],
  owner2_sign_date: [454.69, 724.3, 584.25, 738.55],
};

/** Checkboxes, over the empty squares printed on the template (its own checkbox fields). */
export const CHECKBOXES: Record<string, Box> = {
  use_working_capital: [28.75, 224.88, 35.75, 231.88],
  use_inventory: [116.02, 224.88, 123.02, 231.88],
  use_equipment: [178.26, 224.88, 185.26, 231.88],
  use_payroll: [245.7, 224.88, 252.7, 231.88],
  use_other: [297.23, 224.88, 304.23, 231.88],
  premises_own: [313.38, 198.62, 320.38, 205.62],
  premises_rent: [356.12, 198.62, 363.12, 205.62],
  liens_no: [408.25, 224.88, 415.25, 231.88],
  liens_yes: [443.92, 224.88, 450.92, 231.88],
  term_3: [218.5, 469.38, 225.5, 476.38],
  term_6: [262.98, 469.38, 269.98, 476.38],
  term_9: [307.49, 469.38, 314.49, 476.38],
  term_12: [352, 469.38, 359, 476.38],
};

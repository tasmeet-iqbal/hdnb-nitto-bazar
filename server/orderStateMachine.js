'use strict';
// Single source of truth for the happy-path order lifecycle. Every persona route
// calls check() before mutating. Side effects (delivery rows, payment collection)
// live in the routes but the allowed transitions and personas live only here.

// action -> {from, to, persona}
const TRANSITIONS = {
  accept:   { from: 'placed',          to: 'seller_accepted', persona: 'seller' },
  handover: { from: 'seller_accepted', to: 'handed_over',     persona: 'seller' },
  assign:   { from: 'handed_over',     to: 'assigned',        persona: 'ops' },
  pickup:   { from: 'assigned',        to: 'picked_up',       persona: 'rider' },
  deliver:  { from: 'picked_up',       to: 'delivered',       persona: 'rider' }
};

// The ordered status track for building a timeline in the buyer view.
const TRACK = ['placed', 'seller_accepted', 'handed_over', 'assigned', 'picked_up', 'delivered'];

// check(order, action, persona): returns {ok:true, to} or {ok:false, code, error, current_status}.
// Persona mismatch is a 403; wrong current status is a 409 invalid_transition.
function check(order, action, persona) {
  const t = TRANSITIONS[action];
  if (!t) return { ok: false, code: 400, error: 'unknown_action' };
  if (persona !== t.persona) {
    return { ok: false, code: 403, error: 'wrong_persona', required: t.persona };
  }
  if (!order) return { ok: false, code: 404, error: 'order_not_found' };
  if (order.status !== t.from) {
    return { ok: false, code: 409, error: 'invalid_transition', current_status: order.status };
  }
  return { ok: true, to: t.to };
}

module.exports = { TRANSITIONS, TRACK, check };

"""Helpers for recording workflow notifications within the caller's transaction."""


def notify_assignment(cur, contract_id, role, assigned_to, message):
    """Notify the named assignee, or all users in the role when unassigned."""
    cur.execute(
        """
        INSERT INTO notifications (user_id, contract_id, type, message)
        SELECT id, %(contract_id)s, 'STEP_ASSIGNED', %(message)s
        FROM users
        WHERE id = %(assigned_to)s::uuid
           OR (%(assigned_to)s::uuid IS NULL AND role = %(role)s::user_role)
        RETURNING id
        """,
        {
            "contract_id": contract_id,
            "role": role,
            "assigned_to": assigned_to,
            "message": message,
        },
    )
    return len(cur.fetchall())

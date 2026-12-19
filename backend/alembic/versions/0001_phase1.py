"""add_payment_tables_and_security_phase1

Revision ID: 0001_phase1
Revises: 
Create Date: 2026-11-28
"""
from alembic import op
import sqlalchemy as sa

revision = '0001_phase1'
down_revision = None
branch_labels = None
depends_on = None


def upgrade():
    bind = op.get_bind()
    inspector = sa.inspect(bind)
    tables = set(inspector.get_table_names())

    # Drop old PCI-DSS-violating saved_cards table if present
    if 'saved_cards' in tables:
        op.drop_table('saved_cards')

    # Update driver_profiles if present
    if 'driver_profiles' in tables:
        cols = {c['name'] for c in inspector.get_columns('driver_profiles')}
        with op.batch_alter_table('driver_profiles') as batch:
            if 'aadhar_card_number' in cols:
                batch.drop_column('aadhar_card_number')
            if 'kyc_status' not in cols:
                batch.add_column(sa.Column('kyc_status', sa.String(32), nullable=False, server_default='pending'))
            if 'kyc_reference_id' not in cols:
                batch.add_column(sa.Column('kyc_reference_id', sa.String(128), nullable=True))
            if 'kyc_verified_at' not in cols:
                batch.add_column(sa.Column('kyc_verified_at', sa.DateTime(timezone=True), nullable=True))

    # Create payment_methods (tokenized, PCI-SAQ-A)
    if 'payment_methods' not in tables:
        op.create_table(
            'payment_methods',
            sa.Column('id', sa.Integer, primary_key=True),
            sa.Column('user_id', sa.Integer, sa.ForeignKey('users.id', ondelete='CASCADE'), nullable=False, index=True),
            sa.Column('gateway', sa.String(32), nullable=False, server_default='razorpay'),
            sa.Column('gateway_customer_id', sa.String(128), nullable=False),
            sa.Column('gateway_token', sa.String(128), unique=True, nullable=False),
            sa.Column('method_type', sa.String(32), nullable=False),
            sa.Column('card_brand', sa.String(32), nullable=True),
            sa.Column('last4', sa.String(4), nullable=True),
            sa.Column('is_default', sa.Boolean, nullable=False, server_default=sa.text('false')),
            sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        )

    # Create wallet_entries (double-entry immutable ledger)
    if 'wallet_entries' not in tables:
        op.create_table(
            'wallet_entries',
            sa.Column('id', sa.Integer, primary_key=True),
            sa.Column('user_id', sa.Integer, sa.ForeignKey('users.id'), nullable=False, index=True),
            sa.Column('amount', sa.Float, nullable=False),
            sa.Column('balance_after', sa.Float, nullable=False),
            sa.Column('description', sa.String(256), nullable=False),
            sa.Column('reference_type', sa.String(64), nullable=True),
            sa.Column('reference_id', sa.String(128), nullable=True),
            sa.Column('gateway_payment_id', sa.String(128), nullable=True),
            sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        )

    # Create refresh_tokens
    if 'refresh_tokens' not in tables:
        op.create_table(
            'refresh_tokens',
            sa.Column('id', sa.Integer, primary_key=True),
            sa.Column('user_id', sa.Integer, sa.ForeignKey('users.id'), nullable=False, index=True),
            sa.Column('token_hash', sa.String(128), unique=True, nullable=False),
            sa.Column('device_id', sa.String(128), nullable=True),
            sa.Column('expires_at', sa.DateTime(timezone=True), nullable=False),
            sa.Column('revoked', sa.Boolean, nullable=False, server_default=sa.text('false')),
            sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
        )

    # Create payment_orders (idempotent checkout tracking)
    if 'payment_orders' not in tables:
        op.create_table(
            'payment_orders',
            sa.Column('id', sa.Integer, primary_key=True),
            sa.Column('user_id', sa.Integer, sa.ForeignKey('users.id'), nullable=False, index=True),
            sa.Column('gateway_order_id', sa.String(128), unique=True, nullable=False),
            sa.Column('idempotency_key', sa.String(128), unique=True, nullable=False),
            sa.Column('amount', sa.Float, nullable=False),
            sa.Column('currency', sa.String(8), server_default='INR'),
            sa.Column('purpose', sa.String(64), nullable=False),
            sa.Column('reference_id', sa.Integer, nullable=True),
            sa.Column('status', sa.String(32), server_default='created'),
            sa.Column('gateway_payment_id', sa.String(128), nullable=True),
            sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
            sa.Column('updated_at', sa.DateTime(timezone=True), nullable=True),
        )


def downgrade():
    op.drop_table('payment_orders')
    op.drop_table('refresh_tokens')
    op.drop_table('wallet_entries')
    op.drop_table('payment_methods')

    op.create_table(
        'saved_cards',
        sa.Column('id', sa.Integer, primary_key=True),
        sa.Column('user_id', sa.Integer, sa.ForeignKey('users.id'), nullable=False),
        sa.Column('last4', sa.String, nullable=False),
        sa.Column('brand', sa.String, nullable=False),
        sa.Column('expiry_month', sa.String, nullable=False),
        sa.Column('expiry_year', sa.String, nullable=False),
        sa.Column('holder_name', sa.String, nullable=False),
        sa.Column('created_at', sa.DateTime(timezone=True), server_default=sa.func.now()),
    )

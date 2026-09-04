resource "aws_security_group" "rds_sg" {
  name        = "lee-rds-security-group"
  description = "Allow inbound PostgreSQL traffic from the existing EC2 instance"
  vpc_id      = var.vpc_id

  ingress {
    description     = "PostgreSQL from EC2"
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [var.ec2_security_group_id]
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }

  tags = {
    Name = "lee-rds-sg"
  }
}

"""S3-compatible object storage (MinIO locally, Cloudflare R2 in prod)."""
import os
import boto3
from botocore.config import Config

_BUCKET = os.getenv("S3_BUCKET", "holdyngs")

def _client():
    return boto3.client(
        "s3",
        endpoint_url=os.getenv("S3_ENDPOINT", "http://localhost:9000"),
        aws_access_key_id=os.getenv("S3_ACCESS_KEY", "minioadmin"),
        aws_secret_access_key=os.getenv("S3_SECRET_KEY", "minioadmin"),
        region_name=os.getenv("S3_REGION", "auto"),
        config=Config(signature_version="s3v4"),
    )

def upload_bytes(key: str, data: bytes, content_type: str = "application/pdf") -> str:
    _client().put_object(Bucket=_BUCKET, Key=key, Body=data, ContentType=content_type)
    return key

def presigned_url(key: str, expires: int = 3600) -> str:
    return _client().generate_presigned_url(
        "get_object", Params={"Bucket": _BUCKET, "Key": key}, ExpiresIn=expires)
